"use client";

import { create } from "zustand";

type Theme = "light" | "dark" | "system";
const STORAGE_KEY = "kweris-theme";

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  const resolved =
    theme === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : theme;
  root.classList.toggle("dark", resolved === "dark");
}

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  init: () => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  theme: "system",
  setTheme: (theme) => {
    set({ theme });
    localStorage.setItem(STORAGE_KEY, theme);
    applyTheme(theme);
    // Best-effort sync to the server so it's part of a full-account export;
    // never blocks the UI and failure here is silently ignored.
    fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme }),
    }).catch(() => {});
  },
  init: () => {
    const saved = (localStorage.getItem(STORAGE_KEY) as Theme | null) || "system";
    set({ theme: saved });
    applyTheme(saved);
  },
}));
