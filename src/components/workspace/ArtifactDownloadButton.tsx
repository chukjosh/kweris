"use client";

import { Download } from "lucide-react";
import { downloadArtifactFile } from "@/lib/downloadArtifact";

export function ArtifactDownloadButton({
  content,
  title,
  extension,
  mimeType,
}: {
  content: string;
  title: string;
  extension: string;
  mimeType: string;
}) {
  return (
    <button
      onClick={() => downloadArtifactFile(content, title, extension, mimeType)}
      className="flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
    >
      <Download size={12} /> Download .{extension}
    </button>
  );
}
