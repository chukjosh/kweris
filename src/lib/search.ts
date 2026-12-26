import type { SearchProvider } from "@/lib/searchProviders";

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

export async function runSearch(
  query: string,
  provider: SearchProvider,
  apiKey: string
): Promise<{ results: SearchResult[] } | { error: string }> {
  if (provider === "brave") {
    const url = new URL("https://api.search.brave.com/res/v1/web/search");
    url.searchParams.set("q", query);
    url.searchParams.set("count", "8");

    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "X-Subscription-Token": apiKey,
      },
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { error: `Brave Search API returned ${res.status}: ${body.slice(0, 300)}` };
    }

    const data = await res.json();
    const results: SearchResult[] = (data?.web?.results ?? []).map(
      (r: { title?: string; url?: string; description?: string }) => ({
        title: r.title ?? "",
        url: r.url ?? "",
        snippet: r.description ?? "",
      })
    );

    return { results };
  }

  return { error: "Unhandled search provider" };
}
