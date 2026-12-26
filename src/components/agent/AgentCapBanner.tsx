"use client";

import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { AlertTriangle } from "lucide-react";

export function AgentCapBanner() {
  const { agentCycleCount, agentLog, resetAgentLoop } = useWorkspaceStore();
  const cappedOut = agentCycleCount >= 10;

  if (!cappedOut) return null;

  return (
    <div className="flex items-center justify-between gap-3 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-400 text-xs px-4 py-2">
      <div className="flex items-center gap-2">
        <AlertTriangle size={14} />
        <span>
          Agent stopped after 10 cycles ({agentLog.length} action{agentLog.length === 1 ? "" : "s"} logged) to
          prevent a runaway loop.
        </span>
      </div>
      <button
        onClick={resetAgentLoop}
        className="underline underline-offset-2 hover:no-underline shrink-0"
      >
        Reset
      </button>
    </div>
  );
}
