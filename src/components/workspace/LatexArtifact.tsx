"use client";

import { Fragment, useMemo } from "react";
import { BlockMath, InlineMath } from "react-katex";
import "katex/dist/katex.min.css";

/**
 * The model is asked (see systemPrompt.ts) to write LaTeX artifacts as
 * plain text with $$...$$ for display math and $...$ for inline math,
 * with any surrounding prose as ordinary text. This splits on those
 * delimiters and renders each segment appropriately, rather than
 * requiring the whole artifact to be one giant equation.
 */
function splitSegments(content: string) {
  const segments: { type: "text" | "block" | "inline"; value: string }[] = [];
  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content))) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", value: content.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined) {
      segments.push({ type: "block", value: match[1].trim() });
    } else if (match[2] !== undefined) {
      segments.push({ type: "inline", value: match[2].trim() });
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < content.length) {
    segments.push({ type: "text", value: content.slice(lastIndex) });
  }
  return segments;
}

export function LatexArtifact({ content }: { content: string }) {
  const segments = useMemo(() => splitSegments(content), [content]);

  return (
    <div className="p-4 text-sm leading-relaxed text-neutral-900 dark:text-neutral-100 overflow-auto h-full">
      {segments.map((seg, i) => {
        if (seg.type === "block") {
          try {
            return (
              <div key={i} className="my-3 overflow-x-auto">
                <BlockMath math={seg.value} />
              </div>
            );
          } catch {
            return (
              <pre key={i} className="text-red-500 text-xs">
                Invalid LaTeX: {seg.value}
              </pre>
            );
          }
        }
        if (seg.type === "inline") {
          try {
            return <InlineMath key={i} math={seg.value} />;
          } catch {
            return <span key={i} className="text-red-500">${seg.value}$</span>;
          }
        }
        return (
          <Fragment key={i}>
            {seg.value.split("\n").map((line, j, arr) => (
              <Fragment key={j}>
                {line}
                {j < arr.length - 1 && <br />}
              </Fragment>
            ))}
          </Fragment>
        );
      })}
    </div>
  );
}
