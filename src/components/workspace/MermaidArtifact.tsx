"use client";

import { useEffect, useId, useRef, useState } from "react";

export function MermaidArtifact({ content }: { content: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = useId().replace(/:/g, "-");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function render() {
      try {
        const mermaid = (await import("mermaid")).default;
        const isDark = document.documentElement.classList.contains("dark");
        mermaid.initialize({
          startOnLoad: false,
          theme: isDark ? "dark" : "default",
          securityLevel: "strict",
        });
        const { svg: rendered } = await mermaid.render(`mermaid-${id}`, content);
        if (!cancelled) {
          setSvg(rendered);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(String(e));
      }
    }

    render();
    return () => {
      cancelled = true;
    };
  }, [content, id]);

  if (error) {
    return (
      <div className="p-4 text-sm text-red-500">
        Couldn&apos;t render this diagram: {error}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="p-4 flex items-center justify-center h-full overflow-auto [&_svg]:max-w-full"
      // The rendered SVG comes from mermaid's own sanitizer (securityLevel:
      // "strict" strips script/foreignObject tags) rather than the model's
      // raw output, so this is markedly safer than dangerouslySetInnerHTML
      // on arbitrary model text - but it's still HTML injection in spirit,
      // so keep securityLevel strict if you ever touch this.
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    >
      {!svg && <span className="text-sm text-neutral-400">Rendering diagram…</span>}
    </div>
  );
}
