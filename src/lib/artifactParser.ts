/**
 * Streaming artifact interceptor.
 *
 * The model is instructed (see systemPrompt.ts) to wrap workspace-rendered
 * content in:
 *
 *   ```xml
 *   <artifact type="react" title="My Component" id="abc123">
 *   ...raw content...
 *   </artifact>
 *   ```
 *
 * This class is fed raw text chunks as they stream in from the Vercel AI SDK
 * and emits callbacks so the UI can:
 *   - hide the raw tag/content from the chat bubble
 *   - open the right-hand workspace panel as soon as the opening tag is seen
 *   - stream artifact body content into the panel live
 *   - know when the artifact is complete
 */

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

export interface ArtifactMeta {
  type: ArtifactType;
  title: string;
  id: string;
  /** Only meaningful for type "code" - e.g. "python", "typescript". */
  language?: string;
}

interface ParserCallbacks {
  onChatText: (text: string) => void; // text that should render in the chat bubble
  onArtifactStart: (meta: ArtifactMeta) => void;
  onArtifactChunk: (chunk: string) => void;
  onArtifactEnd: () => void;
}

const OPEN_TAG_RE = /<artifact\s+([^>]*)>/i;
const ATTR_RE = /(\w+)="([^"]*)"/g;
const CLOSE_TAG = "</artifact>";

type Mode = "chat" | "in-artifact";

export class ArtifactStreamParser {
  private buffer = "";
  private mode: Mode = "chat";
  private callbacks: ParserCallbacks;

  constructor(callbacks: ParserCallbacks) {
    this.callbacks = callbacks;
  }

  /** Feed the next raw text chunk from the model stream. */
  push(chunk: string) {
    this.buffer += chunk;

    // Keep processing the buffer as long as we can make progress.
    // We deliberately hold back a small tail of the buffer in "chat" mode
    // in case an opening tag is split across chunk boundaries.
    while (true) {
      if (this.mode === "chat") {
        const match = this.buffer.match(OPEN_TAG_RE);
        if (!match || match.index === undefined) {
          // No full opening tag yet. Emit everything except a safety tail
          // that might be the start of a "<artifact" tag.
          const safeSplit = this.findSafeChatSplit(this.buffer);
          if (safeSplit > 0) {
            this.callbacks.onChatText(this.buffer.slice(0, safeSplit));
            this.buffer = this.buffer.slice(safeSplit);
          }
          return;
        }

        // Emit any chat text before the tag.
        if (match.index > 0) {
          this.callbacks.onChatText(this.buffer.slice(0, match.index));
        }

        const meta = this.parseAttrs(match[1]);
        this.callbacks.onArtifactStart(meta);
        this.buffer = this.buffer.slice(match.index + match[0].length);
        this.mode = "in-artifact";
        continue;
      }

      // mode === "in-artifact"
      const closeIdx = this.buffer.indexOf(CLOSE_TAG);
      if (closeIdx === -1) {
        // Stream everything except a tail that could be a partial close tag.
        const safeLen = Math.max(0, this.buffer.length - (CLOSE_TAG.length - 1));
        if (safeLen > 0) {
          this.callbacks.onArtifactChunk(this.buffer.slice(0, safeLen));
          this.buffer = this.buffer.slice(safeLen);
        }
        return;
      }

      if (closeIdx > 0) {
        this.callbacks.onArtifactChunk(this.buffer.slice(0, closeIdx));
      }
      this.callbacks.onArtifactEnd();
      this.buffer = this.buffer.slice(closeIdx + CLOSE_TAG.length);
      this.mode = "chat";
    }
  }

  /** Call once the stream has fully ended, in case anything is left over. */
  end() {
    if (this.mode === "chat" && this.buffer) {
      this.callbacks.onChatText(this.buffer);
    }
    this.buffer = "";
    this.mode = "chat";
  }

  private parseAttrs(raw: string): ArtifactMeta {
    const attrs: Record<string, string> = {};
    let m: RegExpExecArray | null;
    ATTR_RE.lastIndex = 0;
    while ((m = ATTR_RE.exec(raw))) {
      attrs[m[1]] = m[2];
    }
    return {
      type: (attrs.type as ArtifactType) || "code",
      title: attrs.title || "Untitled",
      id: attrs.id || crypto.randomUUID(),
      language: attrs.language || undefined,
    };
  }

  /** Don't flush text that might be the prefix of "<artifact" or a code fence. */
  private findSafeChatSplit(buf: string): number {
    const tailCandidates = ["<", "<a", "<ar", "<art", "<arti", "<artif", "<artifa", "<artifac", "<artifact", "```", "```x", "```xm", "```xml"];
    for (let i = 0; i < tailCandidates.length; i++) {
      if (buf.endsWith(tailCandidates[i])) {
        return buf.length - tailCandidates[i].length;
      }
    }
    return buf.length;
  }
}
