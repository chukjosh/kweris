import { tool } from "ai";
import { z } from "zod";
import { runSearch } from "@/lib/search";
import type { SearchProvider } from "@/lib/searchProviders";

/**
 * These tools have NO `execute` function. That's what makes them
 * "client-side" tools in the AI SDK's model: when the model calls one,
 * streamText emits a tool-call part and stops that step - it does not
 * (and cannot) run any code itself, because the actual action has to
 * happen in the user's browser via the extension bridge
 * (src/lib/extensionBridge.ts), not on the server where this route runs.
 *
 * The chat route (src/app/api/chat/route.ts) re-serializes tool-call
 * parts onto its own NDJSON wire format; the client
 * (src/components/chat/ChatPanel.tsx) is what actually dispatches them -
 * through the same confirmation dialog, domain allowlist, and 10-cycle
 * cap already built for manual use - then sends the result back in a
 * follow-up request so the model can continue.
 */

export const browserScrapeTool = tool({
  description:
    "Open a URL in a hidden background browser tab and read its text or HTML content. Use this to look something up on a specific web page. Requires the URL's domain to already be on the user's browser-extension allowlist and requires the user's explicit approval before it runs.",
  inputSchema: z.object({
    url: z.string().describe("The full URL to open and read."),
    selector: z
      .string()
      .optional()
      .describe("CSS selector to scope the read to a specific element. Omit to read the whole page body."),
    mode: z
      .enum(["text", "html"])
      .default("text")
      .describe("Whether to return visible text or raw HTML."),
  }),
});

export const browserNavigateActionTool = tool({
  description:
    "Click a single element or type text into a single input on the browser tab the user currently has open (optionally navigating it to a new URL first). Requires the tab's domain to be on the user's allowlist and requires the user's explicit approval. For filling more than one field, use browserFormFill instead - it's one approval instead of several.",
  inputSchema: z.object({
    selector: z.string().describe("CSS selector of the element to act on."),
    action: z.enum(["click", "type"]),
    value: z.string().optional().describe("Text to type. Required when action is 'type'."),
    url: z.string().optional().describe("If given, navigates the active tab to this URL first."),
    verifySelector: z
      .string()
      .optional()
      .describe("CSS selector to check for after the action, to confirm it actually worked (e.g. a success message)."),
    verifyText: z
      .string()
      .optional()
      .describe("If given, checked as a substring of verifySelector's text content."),
  }),
});

export const browserFormFillTool = tool({
  description:
    "Fill multiple form fields on the user's currently active browser tab in a single step, optionally click a submit element afterward, and optionally verify the result. Requires the tab's domain to be on the user's allowlist and requires one explicit user approval covering all the fields.",
  inputSchema: z.object({
    fields: z
      .array(z.object({ selector: z.string(), value: z.string() }))
      .min(1)
      .describe("The fields to fill, as CSS selector + value pairs."),
    submitSelector: z
      .string()
      .optional()
      .describe("CSS selector of a submit/button element to click after filling the fields."),
    url: z.string().optional().describe("If given, navigates the active tab to this URL first."),
    verifySelector: z
      .string()
      .optional()
      .describe("CSS selector to check for after submitting, to confirm it actually worked."),
    verifyText: z
      .string()
      .optional()
      .describe("If given, checked as a substring of verifySelector's text content."),
  }),
});

export const browserScreenshotTool = tool({
  description:
    "Take a screenshot of the visible viewport of the user's currently active browser tab. Requires the tab's domain to be on the user's allowlist and requires the user's explicit approval. Note: the result currently reports that a capture succeeded and its pixel dimensions, not the image content itself as something you can see - treat it as confirmation a screenshot was taken, not as visual input.",
  inputSchema: z.object({
    url: z.string().optional().describe("If given, navigates the active tab to this URL first."),
  }),
});

export const browserScrollTool = tool({
  description:
    "Scroll the user's currently active browser tab, either by direction/amount or by bringing a specific element into view. Use this for pages that load more content as you scroll (infinite feeds, 'load more' patterns) that browserScrape alone can't reach. Requires the tab's domain to be on the user's allowlist and requires the user's explicit approval.",
  inputSchema: z.object({
    url: z.string().optional().describe("If given, navigates the active tab to this URL first."),
    toSelector: z
      .string()
      .optional()
      .describe("CSS selector of an element to scroll into view. Takes priority over direction/amount if given."),
    direction: z.enum(["up", "down"]).optional().describe("Scroll direction. Ignored if toSelector is given."),
    amount: z
      .union([z.literal("page"), z.number()])
      .optional()
      .describe("'page' scrolls about one viewport height (the default); a number scrolls that many pixels."),
  }),
});

export const agentTools = {
  browserScrape: browserScrapeTool,
  browserNavigateAction: browserNavigateActionTool,
  browserFormFill: browserFormFillTool,
  browserScreenshot: browserScreenshotTool,
  browserScroll: browserScrollTool,
};

export type AgentToolName = keyof typeof agentTools;

/**
 * Unlike the browser tools above, web search doesn't touch the user's
 * real browser at all - it's a plain HTTP call to a search API using a
 * key the user already provided. That's a meaningfully lower risk
 * category (no real tab, no session cookies, no ability to submit a form
 * or click something), so this tool DOES have a server-side `execute` and
 * runs automatically without a confirmation dialog - the same trust model
 * as any other AI SDK tool call, not the browser-acting one.
 *
 * Built as a factory rather than a static export because `execute` needs
 * the request's own search provider + API key, which aren't (and
 * shouldn't be) part of what the model supplies as tool input.
 */
export function createWebSearchTool(provider: SearchProvider, apiKey: string) {
  return tool({
    description:
      "Search the web for pages relevant to a query, returning titles, URLs, and short snippets. Use this to find pages before reading them in more detail - pair with browserScrape or browserNavigateAction to actually open a promising result.",
    inputSchema: z.object({
      query: z.string().describe("The search query."),
    }),
    execute: async ({ query }) => {
      const result = await runSearch(query, provider, apiKey);
      if ("error" in result) {
        return { ok: false, error: result.error };
      }
      return { ok: true, results: result.results };
    },
  });
}
