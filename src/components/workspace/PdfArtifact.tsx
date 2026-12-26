"use client";

import { Download } from "lucide-react";
import { MarkdownArtifact } from "./MarkdownArtifact";

/**
 * The model writes PDF artifacts as plain markdown-ish text (see
 * systemPrompt.ts) - headings with #, plain paragraphs. The preview reuses
 * the markdown renderer for a faithful "what you'll get" view; the
 * download builds an actual paginated PDF from the same text with jsPDF,
 * doing simple heading/paragraph detection and manual line wrapping since
 * jsPDF has no built-in markdown support.
 */
export function PdfArtifact({ content, title }: { content: string; title: string }) {
  const download = async () => {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const marginX = 48;
    const marginTop = 56;
    const maxWidth = doc.internal.pageSize.getWidth() - marginX * 2;
    const pageHeight = doc.internal.pageSize.getHeight();
    let y = marginTop;

    const lines = content.split("\n");
    for (const raw of lines) {
      const line = raw.trimEnd();

      if (line.startsWith("# ")) {
        doc.setFontSize(20).setFont("helvetica", "bold");
        y = writeWrapped(doc, line.slice(2), marginX, y, maxWidth, 24, pageHeight, marginTop);
        continue;
      }
      if (line.startsWith("## ")) {
        doc.setFontSize(16).setFont("helvetica", "bold");
        y = writeWrapped(doc, line.slice(3), marginX, y, maxWidth, 20, pageHeight, marginTop);
        continue;
      }
      if (line.startsWith("### ")) {
        doc.setFontSize(13).setFont("helvetica", "bold");
        y = writeWrapped(doc, line.slice(4), marginX, y, maxWidth, 18, pageHeight, marginTop);
        continue;
      }
      if (line.trim() === "") {
        y += 10;
        continue;
      }

      doc.setFontSize(11).setFont("helvetica", "normal");
      y = writeWrapped(doc, line, marginX, y, maxWidth, 15, pageHeight, marginTop);
    }

    const filename = `${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "document"}.pdf`;
    doc.save(filename);
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-end px-3 py-1.5 border-b border-neutral-200 dark:border-neutral-800">
        <button
          onClick={download}
          className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
        >
          <Download size={12} /> Download .pdf
        </button>
      </div>
      <div className="flex-1 overflow-auto">
        <MarkdownArtifact content={content} downloadable={false} />
      </div>
    </div>
  );
}

function writeWrapped(
  doc: import("jspdf").jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  pageHeight: number,
  marginTop: number
): number {
  const wrapped: string[] = doc.splitTextToSize(text, maxWidth);
  for (const w of wrapped) {
    if (y > pageHeight - marginTop) {
      doc.addPage();
      y = marginTop;
    }
    doc.text(w, x, y);
    y += lineHeight;
  }
  return y;
}
