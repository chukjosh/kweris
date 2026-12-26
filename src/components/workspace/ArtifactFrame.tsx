"use client";

import { useEffect, useRef, useState, useDeferredValue } from "react";
import { Artifact } from "@/store/useWorkspaceStore";

// NOTE on the CDN injection below: loading Tailwind's Play CDN from a
// third-party script tag is convenient for zero-build previews of
// model-generated HTML, but it does mean the sandboxed iframe makes an
// outbound network request. That's an accepted tradeoff of this template -
// swap in a locally-hosted copy of the Play CDN script if you need the
// preview to work fully offline or want tighter control over what the
// sandbox can reach.
const TAILWIND_CDN = `<script src="https://cdn.tailwindcss.com"></script>`;

function wrapHtml(body: string, type: Artifact["type"]): string {
  if (type === "svg") {
    return `<!DOCTYPE html><html><head>${TAILWIND_CDN}<style>html,body{margin:0;display:flex;align-items:center;justify-content:center;height:100%;}</style></head><body>${body}</body></html>`;
  }
  return `<!DOCTYPE html><html><head>${TAILWIND_CDN}</head><body>${body}</body></html>`;
}

export function ArtifactFrame({ artifact, streamingContent, isStreaming, streamingType }: {
  artifact: Artifact | null;
  streamingContent: string;
  isStreaming: boolean;
  /** The type of the artifact currently streaming, since `artifact` is only
   *  set once a version has fully committed. Falls back to the committed
   *  artifact's type once streaming ends. */
  streamingType?: Artifact["type"] | null;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const raw = isStreaming ? streamingContent : artifact?.content ?? "";
  const type = (isStreaming ? streamingType : artifact?.type) ?? "html";
  const deferredRaw = useDeferredValue(raw);
  const [srcDoc, setSrcDoc] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      if (type === "markdown" || type === "code" || type === "mermaid" || type === "chart") {
        // These render via dedicated components elsewhere; this frame is for
        // html/react/svg previews only. Guard just in case.
        setSrcDoc("");
        return;
      }
      setSrcDoc(wrapHtml(deferredRaw, type));
    }, 100);
    return () => clearTimeout(t);
  }, [deferredRaw, type]);

  return (
    <iframe
      ref={iframeRef}
      title="artifact-preview"
      sandbox="allow-scripts allow-downloads allow-modals allow-popups"
      srcDoc={srcDoc}
      className="w-full h-full bg-white border-0"
    />
  );
}
