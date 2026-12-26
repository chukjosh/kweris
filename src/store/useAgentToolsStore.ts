"use client";

import { create } from "zustand";

const STORAGE_KEY = "kweris-agent-tools-enabled";

interface AgentToolsState {
  enabled: boolean;
  setEnabled: (v: boolean) => void;
  init: () => void;
}

/**
 * Whether the model is *offered* the browser-automation tools at all
 * (src/lib/agentTools.ts). Off by default, deliberately separate from the
 * domain allowlist and confirmation dialog - this is the "should the model
 * even be able to try" switch, those are the "is this specific action
 * actually allowed to run" checks. Both layers apply regardless of this
 * setting's state once it's on.
 */
export const useAgentToolsStore = create<AgentToolsState>((set) => ({
  enabled: false,
  setEnabled: (v) => {
    set({ enabled: v });
    localStorage.setItem(STORAGE_KEY, v ? "true" : "false");
  },
  init: () => {
    const saved = localStorage.getItem(STORAGE_KEY);
    set({ enabled: saved === "true" });
  },
}));
