"use client";

import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { ReactNode, useEffect, useState } from "react";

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
  const setPanelSplit = useWorkspaceStore((s) => s.setPanelSplit);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia(MOBILE_BREAKPOINT_QUERY);
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  if (!isWorkspaceOpen) {
    return <div className="h-full w-full">{chat}</div>;
  }

  if (isMobile) {
    return <div className="h-full w-full">{workspace}</div>;
  }

  return (
    <PanelGroup
      direction="horizontal"
      className="h-full w-full"
      onLayout={(sizes: number[]) => {
        if (sizes[1] !== undefined) setPanelSplit(sizes[1]);
      }}
    >
      <Panel defaultSize={50} minSize={30}>
        {chat}
      </Panel>
      <PanelResizeHandle className="w-1 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-400 dark:hover:bg-neutral-600 transition-colors cursor-col-resize" />
      <Panel defaultSize={50} minSize={30} maxSize={70}>
        {workspace}
      </Panel>
    </PanelGroup>
  );
}
