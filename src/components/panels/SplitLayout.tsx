"use client";

import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import type { ImperativePanelHandle } from "react-resizable-panels";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { ReactNode, useEffect, useRef, useState } from "react";

// react-resizable-panels' percentage-based split works fine down to tablet
// widths, but below that (phone-sized viewports) squeezing two panels
// side by side leaves neither one usable. Below md (768px) we skip the
// split entirely and show a single pane at a time - workspace takes over
// full-screen when open, and its own close (X) button doubles as "back to
// chat". This mirrors how most mobile chat/artifact UIs behave rather than
// fighting react-resizable-panels' pixel math at narrow widths.
const MOBILE_BREAKPOINT_QUERY = "(max-width: 767px)";

export function SplitLayout({
  chat,
  workspace,
}: {
  chat: ReactNode;
  workspace: ReactNode;
}) {
  const isWorkspaceOpen = useWorkspaceStore((s) => s.isWorkspaceOpen);
  const panelSplit = useWorkspaceStore((s) => s.panelSplit);
  const setPanelSplit = useWorkspaceStore((s) => s.setPanelSplit);
  const [isMobile, setIsMobile] = useState(false);
  const workspacePanelRef = useRef<ImperativePanelHandle>(null);

  useEffect(() => {
    const mql = window.matchMedia(MOBILE_BREAKPOINT_QUERY);
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const panel = workspacePanelRef.current;
    if (!panel) return;
    if (isWorkspaceOpen) panel.expand();
    else panel.collapse();
  }, [isWorkspaceOpen, isMobile]);

  if (isMobile) {
    return (
      <div className="h-full w-full">
        <div className={isWorkspaceOpen ? "hidden" : "h-full w-full"}>{chat}</div>
        <div className={isWorkspaceOpen ? "h-full w-full" : "hidden"}>{workspace}</div>
      </div>
    );
  }

  return (
    <PanelGroup
      direction="horizontal"
      className="h-full w-full"
      onLayout={(sizes: number[]) => {
        if (sizes[1] !== undefined && sizes[1] > 0) setPanelSplit(sizes[1]);
      }}
    >
      <Panel defaultSize={isWorkspaceOpen ? 100 - panelSplit : 100} minSize={30}>
        {chat}
      </Panel>
      <PanelResizeHandle className="w-1 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-400 dark:hover:bg-neutral-600 transition-colors cursor-col-resize" />
      <Panel
        ref={workspacePanelRef}
        defaultSize={isWorkspaceOpen ? panelSplit : 0}
        minSize={30}
        maxSize={70}
        collapsible
        collapsedSize={0}
      >
        {workspace}
      </Panel>
    </PanelGroup>
  );
}
