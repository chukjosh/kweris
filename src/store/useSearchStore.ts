"use client";

import { create } from "zustand";
import type { SearchProvider } from "@/lib/searchProviders";

const STORAGE_KEY = "kweris-search-config";

interface SearchConfig {
  enabled: boolean;
  provider: SearchProvider;
  apiKey: string;
}

interface SearchState extends SearchConfig {
  setConfig: (c: SearchConfig) => void;
  init: () => void;
}

const DEFAULTS: SearchConfig = { enabled: false, provider: "brave", apiKey: "" };

/**
 * Entirely optional, independent of every other setting in the app. If
 * `enabled` is false or `apiKey` is empty, /api/chat simply never receives
 * search credentials and the webSearch tool is never registered - nothing
 * else about chat, artifacts, or the browser-automation tools depends on
 * this being configured. See the searchEnabled check in
 * src/app/api/chat/route.ts.
 */
export const useSearchStore = create<SearchState>((set) => ({
  ...DEFAULTS,
  setConfig: (c) => {
    set(c);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(c));
  },
  init: () => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    try {
      const parsed = JSON.parse(saved) as SearchConfig;
      set(parsed);
    } catch {
      // ignore corrupt local storage, fall back to defaults already set
    }
  },
}));
