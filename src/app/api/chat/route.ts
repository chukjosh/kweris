import { streamText, stepCountIs } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createMistral } from "@ai-sdk/mistral";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { createOllama } from "ollama-ai-provider-v2";
import { buildSystemPrompt } from "@/lib/systemPrompt";
import { agentTools, createWebSearchTool } from "@/lib/agentTools";
import { PROVIDERS, type Provider } from "@/lib/providers";
import type { SearchProvider } from "@/lib/searchProviders";
import { db, schema } from "@/lib/db";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";

// IMPORTANT: This route is a pass-through only. It never persists the API key
// or the conversation. The key travels from the browser to this route (over
// HTTPS, same-origin) straight into the provider SDK call for this single
// request, and is discarded when the response finishes. If you'd rather the
// key never touch your server at all, call the provider SDK directly from
// the client instead of through this route.
export async function POST(req: Request) {
  const { messages, provider, apiKey, model, baseUrl, agentToolsEnabled, searchProvider, searchApiKey } =
    (await req.json()) as {
      messages: unknown;
      provider: Provider;
      apiKey?: string;
      model?: string;
      baseUrl?: string;
      /** Opt-in: registers the browser-automation tools so the model can call
       *  them. Off by default - nothing about a chat request should silently
       *  make the model think it can act in the user's browser. */
      agentToolsEnabled?: boolean;
      /** Opt-in, independent of agentToolsEnabled: registers a webSearch tool
       *  backed by the given search provider/key. Search doesn't touch the
       *  user's real browser, so - unlike the browser tools - it runs
       *  automatically without a confirmation dialog once enabled. */
      searchProvider?: SearchProvider;
      searchApiKey?: string;
    };

  const def = PROVIDERS[provider];
  if (!def) {
    return new Response(JSON.stringify({ error: "Unknown provider" }), { status: 400 });
  }
  if (!apiKey && !def.keyOptional) {
    return new Response(JSON.stringify({ error: "Missing API key" }), { status: 400 });
  }

  const resolvedModel = model || def.defaultModel;
  let modelInstance;

  try {
    switch (provider) {
      case "openai": {
        modelInstance = createOpenAI({ apiKey })(resolvedModel);
        break;
      }
      case "anthropic": {
        modelInstance = createAnthropic({ apiKey })(resolvedModel);
        break;
      }
      case "google": {
        modelInstance = createGoogleGenerativeAI({ apiKey })(resolvedModel);
        break;
      }
      case "mistral": {
        modelInstance = createMistral({ apiKey })(resolvedModel);
        break;
      }
      case "deepseek": {
        modelInstance = createDeepSeek({ apiKey })(resolvedModel);
        break;
      }
      case "openrouter": {
        modelInstance = createOpenRouter({ apiKey })(resolvedModel);
        break;
      }
      case "ollama": {
        // Ollama runs locally; no real key needed. baseUrl defaults to the
        // local daemon's OpenAI-compatible-ish native API.
        modelInstance = createOllama({
          baseURL: baseUrl || def.defaultBaseUrl,
        })(resolvedModel);
        break;
      }
      default:
        return new Response(JSON.stringify({ error: "Unknown provider" }), { status: 400 });
    }
  } catch (e) {
    return new Response(
      JSON.stringify({ error: `Failed to initialize provider: ${(e as Error).message}` }),
      { status: 500 }
    );
  }

  try {
    const enabledSkills = await db
      .select()
      .from(schema.skills)
      .where(eq(schema.skills.enabled, true));

    const searchEnabled = Boolean(searchProvider && searchApiKey);
    const tools = {
      ...(agentToolsEnabled ? agentTools : {}),
      ...(searchEnabled ? { webSearch: createWebSearchTool(searchProvider!, searchApiKey!) } : {}),
    };
    const hasAnyTools = Object.keys(tools).length > 0;

    const result = streamText({
      model: modelInstance,
      system: buildSystemPrompt(enabledSkills),
      messages: messages as never,
      tools: hasAnyTools ? tools : undefined,
      // The browser tools have no `execute`, so the SDK can never actually
      // auto-continue past one - it stops that step with finishReason
      // 'tool-calls' regardless of this limit, and the client round-trips
      // the result back in a new request (see ChatPanel.tsx). webSearch DOES
      // have `execute`, though, so a step that only calls search can be
      // auto-continued by the SDK within this same request (search, read
      // the results, respond) - stepCountIs(5) gives that room without
      // meaningfully changing the browser-tool behavior, which is bounded
      // by "no result available" rather than by this number.
      stopWhen: hasAnyTools ? stepCountIs(5) : undefined,
    });

    // Custom NDJSON wire format (one JSON object per line) rather than the
    // SDK's own toTextStreamResponse()/toUIMessageStreamResponse(). This is
    // deliberate: toTextStreamResponse() only carries final text and would
    // silently drop tool-call information; toUIMessageStreamResponse() uses
    // the SDK's full UIMessage protocol, which would mean rewriting the
    // client's existing <artifact>-tag text parser (ArtifactStreamParser)
    // and its message/persistence model around UIMessage parts instead of
    // plain strings. A small custom protocol keeps that parser untouched
    // and gives exactly the things the client needs: text deltas (fed
    // straight into ArtifactStreamParser, unchanged), tool-call events for
    // client-side (browser) tools, and tool-result events for server-side
    // (search) tools that already ran - the latter purely for transparency,
    // the client doesn't have to do anything with them. Validated against a
    // scripted mock model before being wired in here - see git history.
    //
    // Line shapes:
    //   {"t":"text","v":"..."}                                  text delta
    //   {"t":"tool-call","id":"...","name":"...","input":{}}     client-side tool the model wants to call
    //   {"t":"tool-result-auto","id":"...","name":"..."}         a server-side tool (e.g. webSearch) already ran
    //   {"t":"error","v":"..."}                                  a stream-level error
    //   {"t":"done"}                                             always the last line
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const part of result.fullStream) {
            if (part.type === "text-delta") {
              controller.enqueue(encoder.encode(JSON.stringify({ t: "text", v: part.text }) + "\n"));
            } else if (part.type === "tool-call") {
              controller.enqueue(
                encoder.encode(
                  JSON.stringify({ t: "tool-call", id: part.toolCallId, name: part.toolName, input: part.input }) +
                    "\n"
                )
              );
            } else if (part.type === "tool-result") {
              controller.enqueue(
                encoder.encode(
                  JSON.stringify({ t: "tool-result-auto", id: part.toolCallId, name: part.toolName }) + "\n"
                )
              );
            } else if (part.type === "error") {
              controller.enqueue(encoder.encode(JSON.stringify({ t: "error", v: String(part.error) }) + "\n"));
            }
          }
        } catch (e) {
          controller.enqueue(encoder.encode(JSON.stringify({ t: "error", v: String(e) }) + "\n"));
        } finally {
          controller.enqueue(encoder.encode(JSON.stringify({ t: "done" }) + "\n"));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: { "Content-Type": "application/x-ndjson; charset=utf-8" },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ error: `Provider request failed: ${(e as Error).message}` }),
      { status: 502 }
    );
  }
}
