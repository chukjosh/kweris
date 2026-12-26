/**
 * Parses the NDJSON wire format /api/chat sends (see route.ts for the
 * exact line shapes). Buffers partial lines across chunk boundaries -
 * `fetch`'s ReadableStream can split a JSON line across two `read()`
 * calls, so this can't just JSON.parse() each decoded chunk directly.
 */

export interface ToolCallEvent {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolResultAutoEvent {
  id: string;
  name: string;
}

interface NdjsonCallbacks {
  onText: (text: string) => void;
  onToolCall: (call: ToolCallEvent) => void;
  /** A server-executed tool (currently just webSearch) already ran -
   *  purely informational, nothing for the caller to dispatch or confirm. */
  onToolResultAuto?: (result: ToolResultAutoEvent) => void;
  onError: (message: string) => void;
}

export class NdjsonStreamParser {
  private buffer = "";
  private callbacks: NdjsonCallbacks;

  constructor(callbacks: NdjsonCallbacks) {
    this.callbacks = callbacks;
  }

  push(chunk: string) {
    this.buffer += chunk;
    const lines = this.buffer.split("\n");
    // The last element is either empty (chunk ended exactly on a newline)
    // or a partial line - hold it back either way until more data arrives.
    this.buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.trim()) continue;
      this.handleLine(line);
    }
  }

  /** Call once the stream has fully ended, in case a final line has no trailing newline. */
  end() {
    if (this.buffer.trim()) {
      this.handleLine(this.buffer);
    }
    this.buffer = "";
  }

  private handleLine(line: string) {
    let parsed: { t: string; v?: string; id?: string; name?: string; input?: Record<string, unknown> };
    try {
      parsed = JSON.parse(line);
    } catch {
      // A malformed line shouldn't take down the whole stream - surface it
      // as chat text so it's at least visible, same as any other server
      // error text would be.
      this.callbacks.onText(line);
      return;
    }

    if (parsed.t === "text" && typeof parsed.v === "string") {
      this.callbacks.onText(parsed.v);
    } else if (parsed.t === "tool-call" && parsed.id && parsed.name) {
      this.callbacks.onToolCall({ id: parsed.id, name: parsed.name, input: parsed.input ?? {} });
    } else if (parsed.t === "tool-result-auto" && parsed.id && parsed.name) {
      this.callbacks.onToolResultAuto?.({ id: parsed.id, name: parsed.name });
    } else if (parsed.t === "error" && typeof parsed.v === "string") {
      this.callbacks.onError(parsed.v);
    }
    // "done" carries no payload the caller needs - the fetch reader loop
    // ending is what actually signals completion.
  }
}
