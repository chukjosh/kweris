"use client";

import { runAgentAction, type PendingAgentAction } from "@/lib/extensionBridge";
import { confirmAgentAction } from "@/store/useAgentConfirmStore";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";

export interface AgentRunResult {
  ok: boolean;
  result?: unknown;
  error?: string;
  /** True if the run was blocked by the hard cycle cap rather than failing normally. */
  cappedOut?: boolean;
}

/**
 * The single choke point every agent-driven browser action should go
 * through. In order:
 *   1. Checks the 10-cycle hard cap (useWorkspaceStore.incrementAgentCycle) -
 *      refuses to even ask for confirmation once the cap is hit, so a runaway
 *      loop can't keep prompting the user forever either.
 *   2. Shows the confirmation dialog and waits for explicit approval.
 *   3. Dispatches to the extension, which independently re-checks the
 *      domain allowlist before doing anything.
 */
export async function runAgentStep(action: PendingAgentAction): Promise<AgentRunResult> {
  const ok = useWorkspaceStore.getState().incrementAgentCycle({
    action: action.tool,
    detail: action.summary,
  });

  if (!ok) {
    return {
      ok: false,
      cappedOut: true,
      error: "Agent hit the 10-cycle safety cap for this task and stopped.",
    };
  }

  const res = await runAgentAction(action, confirmAgentAction);
  return { ok: res.ok, result: res.result, error: res.error };
}
