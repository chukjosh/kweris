import { runSearch } from "@/lib/search";
import { SEARCH_PROVIDERS, type SearchProvider } from "@/lib/searchProviders";

export const runtime = "nodejs";

// Same pattern as /api/chat: the search API key travels from the browser
// straight through this route to the provider for one request, and is
// never persisted server-side. Standalone endpoint kept around for direct
// use - the webSearch AI tool (src/lib/agentTools.ts) calls runSearch()
// directly instead of hitting this route, to avoid a self-referential
// HTTP hop from inside /api/chat.
export async function POST(req: Request) {
  const { query, provider, apiKey } = (await req.json()) as {
    query?: string;
    provider?: SearchProvider;
    apiKey?: string;
  };

  if (!query || !query.trim()) {
    return Response.json({ error: "query is required" }, { status: 400 });
  }
  if (!provider || !SEARCH_PROVIDERS[provider]) {
    return Response.json({ error: "Unknown or missing search provider" }, { status: 400 });
  }
  if (!apiKey) {
    return Response.json({ error: "Missing search API key" }, { status: 400 });
  }

  const result = await runSearch(query, provider, apiKey);
  if ("error" in result) {
    return Response.json({ error: result.error }, { status: 502 });
  }
  return Response.json(result);
}
