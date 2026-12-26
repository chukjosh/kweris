"use client";

import { Children, isValidElement, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Components } from "react-markdown";
import { ArtifactDownloadButton } from "./ArtifactDownloadButton";
import { MermaidArtifact } from "./MermaidArtifact";

const markdownComponents: Components = {
  pre({ children }) {
    const child = Children.toArray(children)[0];
    if (
      isValidElement<{ className?: string; children?: ReactNode }>(child) &&
      child.props.className?.split(/\s+/).includes("language-mermaid")
    ) {
      return <MermaidArtifact content={String(child.props.children ?? "")} />;
    }
    return <pre>{children}</pre>;
  },
};

export function MarkdownArtifact({
  content,
  title = "Document",
  downloadable = true,
}: {
  content: string;
  title?: string;
  downloadable?: boolean;
}) {
  return (
    <div className="h-full flex flex-col">
      {downloadable && (
        <div className="flex justify-end px-3 py-1.5 border-b border-neutral-200 dark:border-neutral-800">
          <ArtifactDownloadButton
            content={content}
            title={title}
            extension="md"
            mimeType="text/markdown"
          />
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-auto p-4 prose prose-sm dark:prose-invert max-w-none prose-pre:bg-neutral-100 dark:prose-pre:bg-neutral-800">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
          {content}
        </ReactMarkdown>
      </div>
    </div>
  );
}
