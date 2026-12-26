"use client";

import { useMemo, useRef, useState } from "react";
import { useWorkspaceStore, type Artifact } from "@/store/useWorkspaceStore";
import { ArtifactFrame } from "./ArtifactFrame";
import { MarkdownArtifact } from "./MarkdownArtifact";
import { MermaidArtifact } from "./MermaidArtifact";
import { ChartArtifact } from "./ChartArtifact";
import { CodeArtifact } from "./CodeArtifact";
import { LatexArtifact } from "./LatexArtifact";
import { SpreadsheetArtifact } from "./SpreadsheetArtifact";
import { SlidesArtifact } from "./SlidesArtifact";
import { PdfArtifact } from "./PdfArtifact";
import { ChevronLeft, ChevronRight, X, RefreshCw, AlertTriangle } from "lucide-react";

export function WorkspacePanel({
  onHighlightEdit,
  onResume,
}: {
  onHighlightEdit: (selected: string, instruction: string) => void;
  onResume?: (partialContent: string) => void;
}) {
  const {
    artifactHistory,
    activeArtifactIndex,
    isStreamingArtifact,
    streamingArtifactType,
    activeArtifactContent,
    streamInterrupted,
    setStreamInterrupted,
    goBackArtifact,
    goForwardArtifact,
    closeWorkspace,
  } = useWorkspaceStore();

  const activeArtifact = artifactHistory[activeArtifactIndex] ?? null;
  const containerRef = useRef<HTMLDivElement>(null);
  const [toolbar, setToolbar] = useState<{ x: number; y: number; text: string } | null>(null);
  const [instruction, setInstruction] = useState("");

  const canGoBack = activeArtifactIndex > 0;
  const canGoForward = activeArtifactIndex < artifactHistory.length - 1;

  const title = isStreamingArtifact ? "Generating…" : activeArtifact?.title ?? "Workspace";

  const handleMouseUp = () => {
    const sel = window.getSelection();
    const text = sel?.toString().trim();
    if (!text || !containerRef.current) {
      setToolbar(null);
      return;
    }
    const range = sel!.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const parentRect = containerRef.current.getBoundingClientRect();
    // Estimate the toolbar's half-width (it's centered on `x` via
    // -translate-x-1/2) so it can't render partly off-screen when the
    // selection is near the left/right edge - most likely on mobile, where
    // the workspace panel is full-viewport-width rather than half a split.
    const estimatedHalfWidth = 150;
    const rawX = rect.left - parentRect.left + rect.width / 2;
    const clampedX = Math.min(
      Math.max(rawX, estimatedHalfWidth),
      parentRect.width - estimatedHalfWidth
    );
    setToolbar({
      x: clampedX,
      y: rect.top - parentRect.top,
      text,
    });
  };

  const submitEdit = () => {
    if (!toolbar || !instruction.trim()) return;
    onHighlightEdit(toolbar.text, instruction.trim());
    setToolbar(null);
    setInstruction("");
  };

  const isFrameType = useMemo(() => {
    const type = isStreamingArtifact ? streamingArtifactType : activeArtifact?.type;
    return ["html", "svg"].includes(type ?? "html");
  }, [activeArtifact, isStreamingArtifact, streamingArtifactType]);

  function renderCommittedArtifact(artifact: Artifact) {
    switch (artifact.type) {
      case "markdown":
        return <MarkdownArtifact content={artifact.content} title={artifact.title} />;
      case "mermaid":
        return <MermaidArtifact content={artifact.content} />;
      case "chart":
        return <ChartArtifact content={artifact.content} />;
      case "latex":
        return <LatexArtifact content={artifact.content} />;
      case "spreadsheet":
        return <SpreadsheetArtifact content={artifact.content} title={artifact.title} />;
      case "slides":
        return <SlidesArtifact content={artifact.content} title={artifact.title} />;
      case "pdf":
        return <PdfArtifact content={artifact.content} title={artifact.title} />;
      case "code":
        return <CodeArtifact content={artifact.content} language={artifact.language} title={artifact.title} />;
      case "react":
        return <CodeArtifact content={artifact.content} language="tsx" title={artifact.title} />;
      case "html":
      case "svg":
        return <ArtifactFrame artifact={artifact} streamingContent="" isStreaming={false} />;
      default:
        return (
          <pre className="p-4 text-sm whitespace-pre-wrap font-mono text-neutral-900 dark:text-neutral-100">
            {artifact.content}
          </pre>
        );
    }
  }

  return (
    <div className="h-full w-full flex flex-col border-l border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
      <div className="flex items-center justify-between px-3 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900">
        <div className="flex items-center gap-1">
          <button
            onClick={goBackArtifact}
            disabled={!canGoBack}
            className="p-1 rounded disabled:opacity-30 hover:bg-neutral-200 dark:hover:bg-neutral-800"
            aria-label="Previous version"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            onClick={goForwardArtifact}
            disabled={!canGoForward}
            className="p-1 rounded disabled:opacity-30 hover:bg-neutral-200 dark:hover:bg-neutral-800"
            aria-label="Next version"
          >
            <ChevronRight size={16} />
          </button>
          <span className="text-sm font-medium ml-2 truncate max-w-[240px]">{title}</span>
        </div>
        <button onClick={closeWorkspace} className="p-1 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800" aria-label="Close workspace">
          <X size={16} />
        </button>
      </div>

      {streamInterrupted && (
        <div className="flex items-center justify-between gap-3 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-400 text-xs px-3 py-2">
          <div className="flex items-center gap-1.5">
            <AlertTriangle size={13} />
            <span>Generation was interrupted - nothing after this point was received.</span>
          </div>
          <button
            onClick={() => {
              setStreamInterrupted(false);
              onResume?.(activeArtifactContent);
            }}
            className="flex items-center gap-1 underline underline-offset-2 hover:no-underline shrink-0"
          >
            <RefreshCw size={12} /> Resume
          </button>
        </div>
      )}

      <div ref={containerRef} className="relative flex-1 overflow-auto" onMouseUp={handleMouseUp}>
        {isStreamingArtifact ? (
          isFrameType ? (
            <ArtifactFrame
              artifact={activeArtifact}
              streamingContent={activeArtifactContent}
              isStreaming
              streamingType={streamingArtifactType}
            />
          ) : (
            <pre className="p-4 text-sm whitespace-pre-wrap font-mono text-neutral-900 dark:text-neutral-100">
              {activeArtifactContent}
              <span className="animate-pulse">▍</span>
            </pre>
          )
        ) : activeArtifact ? (
          renderCommittedArtifact(activeArtifact)
        ) : (
          <div className="p-4 text-sm text-neutral-400">Nothing to show yet.</div>
        )}

        {toolbar && (
          <div
            className="absolute z-10 -translate-x-1/2 -translate-y-full bg-neutral-900 text-white rounded-md shadow-lg flex items-center gap-1 p-1"
            style={{ left: toolbar.x, top: toolbar.y - 8 }}
          >
            <input
              autoFocus
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitEdit()}
              placeholder="Ask AI to change this…"
              className="bg-transparent text-sm px-2 py-1 outline-none w-40 sm:w-56 placeholder:text-neutral-400"
            />
            <button onClick={submitEdit} className="text-xs px-2 py-1 bg-neutral-700 rounded hover:bg-neutral-600">
              Go
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
