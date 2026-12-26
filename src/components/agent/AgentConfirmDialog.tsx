"use client";

import { useAgentConfirmStore } from "@/store/useAgentConfirmStore";
import { ShieldAlert } from "lucide-react";

export function AgentConfirmDialog() {
  const { current, respond } = useAgentConfirmStore();

  if (!current) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60]">
      <div className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-xl p-5 w-[92vw] max-w-[420px] mx-4 shadow-xl space-y-4">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400 shrink-0">
            <ShieldAlert size={18} />
          </div>
          <div>
            <h2 className="font-semibold text-sm">Kweris wants to act in your browser</h2>
            <p className="text-xs text-neutral-500 mt-0.5">{current.tool.replaceAll("_", " ")}</p>
          </div>
        </div>

        <p className="text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-md px-3 py-2">
          {current.summary}
        </p>

        <p className="text-xs text-neutral-400">
          This only proceeds on approved domains. You can manage the allowlist and review
          past actions in Agent Settings.
        </p>

        <div className="flex justify-end gap-2 pt-1">
          <button
            onClick={() => respond(false)}
            className="text-sm px-3 py-1.5 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            Deny
          </button>
          <button
            onClick={() => respond(true)}
            className="text-sm px-3 py-1.5 rounded-md bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900"
          >
            Approve
          </button>
        </div>
      </div>
    </div>
  );
}
