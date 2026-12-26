"use client";

import { create } from "zustand";
import type { PendingAgentAction } from "@/lib/extensionBridge";

interface ConfirmState {
  current: PendingAgentAction | null;
  resolve: ((approved: boolean) => void) | null;
  request: (action: PendingAgentAction) => Promise<boolean>;
  respond: (approved: boolean) => void;
}

export const useAgentConfirmStore = create<ConfirmState>((set, get) => ({
  current: null,
  resolve: null,
  request: (action) =>
    new Promise<boolean>((resolve) => {
      set({ current: action, resolve });
    }),
  respond: (approved) => {
    const { resolve } = get();
    resolve?.(approved);
    set({ current: null, resolve: null });
  },
}));

/** Pass this to runAgentAction() anywhere in the app to gate on user approval. */
export async function confirmAgentAction(action: PendingAgentAction): Promise<boolean> {
  return useAgentConfirmStore.getState().request(action);
}
