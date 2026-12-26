export type SearchProvider = "brave";

export interface SearchProviderDef {
  id: SearchProvider;
  label: string;
  keyPlaceholder: string;
  signupUrl: string;
}

export const SEARCH_PROVIDERS: Record<SearchProvider, SearchProviderDef> = {
  brave: {
    id: "brave",
    label: "Brave Search",
    keyPlaceholder: "BSA…",
    signupUrl: "https://brave.com/search/api/",
  },
};

export const SEARCH_PROVIDER_LIST = Object.values(SEARCH_PROVIDERS);
