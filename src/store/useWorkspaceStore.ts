import { create } from "zustand";
import type { Provider } from "@/lib/providers";

export type ArtifactType =
  | "code"
  | "html"
  | "react"
  | "markdown"
  | "svg"
  | "mermaid"
  | "chart"
  | "latex"
  | "spreadsheet"
  | "slides"
  | "pdf";

export interface Artifact {
  id: string;
  type: ArtifactType;
  title: string;
  content: string;
  /** Only meaningful for type "code" - e.g. "python", "typescript". */
  language?: string;
  createdAt: number;
}

export interface AgentCycleLog {
  cycle: number;
  action: string;
  detail: string;
  timestamp: number;
}

interface WorkspaceState {
  // Layout
  panelSplit: number; // 0-100, right panel width %
  isWorkspaceOpen: boolean;
  workspaceCloseVersion: number;
  openWorkspace: () => void;
  closeWorkspace: () => void;
  setPanelSplit: (pct: number) => void;

  // Artifacts
  artifactHistory: Artifact[];
  activeArtifactIndex: number;
  activeArtifactContent: string; // used while streaming, before commit
  isStreamingArtifact: boolean;
  streamingArtifactType: ArtifactType | null;
  /** True when a connection dropped mid-artifact-stream - activeArtifactContent
   *  still holds everything received so far, so a "Resume Generation" UI can
   *  offer to continue from there instead of losing the partial output. */
  streamInterrupted: boolean;
  setStreamInterrupted: (v: boolean) => void;
  /** Metadata captured from the opening <artifact> tag, held until the
   *  stream ends and it's time to commit a full Artifact. Not meant to be
   *  read by consumers - internal to the streaming lifecycle. */
  pendingArtifactMeta: { type: ArtifactType; title: string; id: string; language?: string } | null;
  startStreamingArtifact: (meta: { type: ArtifactType; title: string; id: string; language?: string }) => void;
  appendStreamingArtifact: (chunk: string) => void;
  finishStreamingArtifact: () => void;
  goBackArtifact: () => void;
  goForwardArtifact: () => void;
  /** Replaces artifactHistory wholesale - used when switching conversations,
   *  to load persisted artifacts back in (or clear the panel for a fresh
   *  chat). Opens the workspace when artifacts are present unless the user
   *  closed it while the history was loading. */
  loadArtifactHistory: (artifacts: Artifact[], closeVersion?: number) => void;

  // Provider keys (client-side only, never persisted server-side - see
  // /api/chat's pass-through comment for the exact flow)
  apiKeys: Partial<Record<Provider, string>>;
  setApiKey: (provider: Provider, key: string) => void;

  // Agent loop (browser extension automation)
  agentCycleCount: number;
  agentLog: AgentCycleLog[];
  agentRunning: boolean;
  incrementAgentCycle: (entry: Omit<AgentCycleLog, "cycle" | "timestamp">) => boolean; // returns false if cap hit
  resetAgentLoop: () => void;
}

const MAX_AGENT_CYCLES = 10;

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  panelSplit: 50,
  isWorkspaceOpen: false,
  workspaceCloseVersion: 0,
  openWorkspace: () => set({ isWorkspaceOpen: true }),
  closeWorkspace: () =>
    set((s) => ({
      isWorkspaceOpen: false,
      workspaceCloseVersion: s.workspaceCloseVersion + 1,
    })),
  setPanelSplit: (pct) => set({ panelSplit: Math.min(70, Math.max(30, pct)) }),

  artifactHistory: [],
  activeArtifactIndex: -1,
  activeArtifactContent: "",
  isStreamingArtifact: false,
  streamingArtifactType: null,
  streamInterrupted: false,
  setStreamInterrupted: (v) => set({ streamInterrupted: v }),
  pendingArtifactMeta: null,

  startStreamingArtifact: (meta) => {
    set({
      isStreamingArtifact: true,
      isWorkspaceOpen: true,
      activeArtifactContent: "",
      streamingArtifactType: meta.type,
      streamInterrupted: false,
      pendingArtifactMeta: meta,
    });
  },

  appendStreamingArtifact: (chunk) =>
    set((s) => ({ activeArtifactContent: s.activeArtifactContent + chunk })),

  finishStreamingArtifact: () =>
    set((s) => {
      const meta = s.pendingArtifactMeta;
      if (!meta) return { isStreamingArtifact: false, streamingArtifactType: null };
      const artifact: Artifact = {
        id: meta.id,
        type: meta.type,
        title: meta.title,
        content: s.activeArtifactContent,
        language: meta.language,
        createdAt: Date.now(),
      };
      const truncated = s.artifactHistory.slice(0, s.activeArtifactIndex + 1);
      const nextHistory = [...truncated, artifact];
      return {
        isStreamingArtifact: false,
        streamingArtifactType: null,
        pendingArtifactMeta: null,
        artifactHistory: nextHistory,
        activeArtifactIndex: nextHistory.length - 1,
      };
    }),

  goBackArtifact: () =>
    set((s) => ({ activeArtifactIndex: Math.max(0, s.activeArtifactIndex - 1) })),
  goForwardArtifact: () =>
    set((s) => ({
      activeArtifactIndex: Math.min(s.artifactHistory.length - 1, s.activeArtifactIndex + 1),
    })),
  loadArtifactHistory: (artifacts, closeVersion) =>
    set((s) => ({
      artifactHistory: artifacts,
      activeArtifactIndex: artifacts.length - 1,
      isWorkspaceOpen:
        closeVersion === undefined || closeVersion === s.workspaceCloseVersion
          ? artifacts.length > 0
          : s.isWorkspaceOpen,
      isStreamingArtifact: false,
      streamingArtifactType: null,
      streamInterrupted: false,
      pendingArtifactMeta: null,
      activeArtifactContent: "",
    })),

  apiKeys: {},
  setApiKey: (provider, key) =>
    set((s) => ({ apiKeys: { ...s.apiKeys, [provider]: key } })),

  agentCycleCount: 0,
  agentLog: [],
  agentRunning: false,
  incrementAgentCycle: (entry) => {
    const state = get();
    if (state.agentCycleCount >= MAX_AGENT_CYCLES) {
      set({ agentRunning: false });
      return false;
    }
    const cycle = state.agentCycleCount + 1;
    set({
      agentCycleCount: cycle,
      agentLog: [...state.agentLog, { ...entry, cycle, timestamp: Date.now() }],
      agentRunning: cycle < MAX_AGENT_CYCLES,
    });
    return true;
  },
  resetAgentLoop: () => set({ agentCycleCount: 0, agentLog: [], agentRunning: false }),
}));
