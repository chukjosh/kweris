"use client";

/**
 * Client-side bridge to the companion Kweris browser extension. Talks over
 * window.postMessage, matching the protocol implemented in
 * extension/content.js and extension/background.js.
 *
 * Every browser-acting call (scrape / navigate-action / file-write) goes
 * through `runAgentAction`, which:
 *   1. asks the caller-supplied `confirm` callback before doing anything -
 *      the UI is expected to show the user exactly what's about to happen
 *      and only proceed on explicit approval
 *   2. relies on the extension's own allowlist check as a second,
 *      independent gate (defense in depth - a bug in the confirmation UI
 *      still can't reach an unapproved domain)
 *   3. surfaces a distinct DOMAIN_NOT_ALLOWED error so the UI can offer
 *      "add this domain to the allowlist" instead of a generic failure
 */

export type AgentTool =
  | "BROWSER_SCRAPE"
  | "BROWSER_NAVIGATE_ACTION"
  | "BROWSER_FORM_FILL"
  | "BROWSER_SCREENSHOT"
  | "BROWSER_SCROLL"
  | "NATIVE_FILE_WRITE";
type AllowlistTool = "ALLOWLIST_GET" | "ALLOWLIST_SET" | "ALLOWLIST_ADD" | "LOG_GET" | "LOG_CLEAR";

interface BridgeResponse<T = unknown> {
  ok: boolean;
  result?: T;
  error?: string;
}

let bridgeReady = false;
if (typeof window !== "undefined") {
  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.data?.source === "kweris-extension" && event.data?.type === "BRIDGE_READY") {
      bridgeReady = true;
    }
  });
}

export function isExtensionConnected() {
  return bridgeReady;
}

/**
 * Actively verifies the extension is reachable instead of relying on the
 * passive `bridgeReady` flag above, which is only set by a one-time
 * BRIDGE_READY broadcast content.js fires when it is first injected. If
 * the page was not listening yet, or the broadcast arrived before this
 * module loaded, the flag stays false for that whole page load with no way
 * to recheck. This sends a PING and waits for the PONG that content.js
 * answers immediately, so callers can check on demand.
 */
export function checkExtensionConnection(timeoutMs = 2000): Promise<boolean> {
  return new Promise((resolve) => {
    const requestId = crypto.randomUUID();
    const timeout = setTimeout(() => {
      window.removeEventListener("message", handler);
      resolve(false);
    }, timeoutMs);

    function handler(event: MessageEvent) {
      if (event.source !== window) return;
      const data = event.data;
      if (data?.source !== "kweris-extension" || data?.requestId !== requestId || data?.type !== "PONG") return;
      clearTimeout(timeout);
      window.removeEventListener("message", handler);
      bridgeReady = true; // a successful PONG is as good a signal as BRIDGE_READY
      resolve(true);
    }

    window.addEventListener("message", handler);
    window.postMessage({ source: "kweris", type: "PING", requestId }, "*");
  });
}

function callExtension<T = unknown>(
  type: AgentTool | AllowlistTool,
  payload: Record<string, unknown>
): Promise<BridgeResponse<T>> {
  return new Promise((resolve) => {
    const requestId = crypto.randomUUID();
    const timeout = setTimeout(() => {
      window.removeEventListener("message", handler);
      resolve({ ok: false, error: "Extension bridge timed out (is the extension installed?)" });
    }, 20000);

    function handler(event: MessageEvent) {
      if (event.source !== window) return;
      const data = event.data;
      if (data?.source !== "kweris-extension" || data.requestId !== requestId) return;
      clearTimeout(timeout);
      window.removeEventListener("message", handler);
      resolve({ ok: data.ok, result: data.result, error: data.error });
    }

    window.addEventListener("message", handler);
    window.postMessage({ source: "kweris", type, requestId, payload }, "*");
  });
}

export interface PendingAgentAction {
  tool: AgentTool;
  /** Short human-readable description shown in the confirmation dialog. */
  summary: string;
  payload: Record<string, unknown>;
}

/**
 * Runs `confirm(action)` before dispatching anything to the extension.
 * `confirm` should resolve to `true` only on explicit user approval.
 */
export async function runAgentAction<T = unknown>(
  action: PendingAgentAction,
  confirm: (action: PendingAgentAction) => Promise<boolean>
): Promise<BridgeResponse<T>> {
  const approved = await confirm(action);
  if (!approved) {
    return { ok: false, error: "USER_DECLINED" };
  }
  return callExtension<T>(action.tool, action.payload);
}

/**
 * Feedback from a verification check after an action - set only when the
 * caller supplied verifySelector, since without one there's no signal to
 * report and pretending there was would be misleading.
 */
export interface VerificationResult {
  /** Whether verifySelector matched anything on the page after the action. */
  found: boolean;
  /** Whether verifyText was found in that element's text - null if no
   *  verifyText was given (verifySelector alone still confirms presence). */
  matched: boolean | null;
  /** First 200 chars of the verified element's text, for debugging. */
  text: string | null;
}

export function browserScrapeAction(
  url: string,
  selector?: string,
  mode: "text" | "html" = "text"
): PendingAgentAction {
  return {
    tool: "BROWSER_SCRAPE",
    summary: `Open ${safeHost(url)} in a hidden tab and read ${selector ? `"${selector}"` : "the page"}`,
    payload: { url, selector, mode },
  };
}

export function browserNavigateAction(opts: {
  selector: string;
  action: "click" | "type";
  value?: string;
  url?: string;
  /** Element to check for after the action, e.g. a success/error message. */
  verifySelector?: string;
  /** If given, checked as a substring of verifySelector's text. */
  verifyText?: string;
}): PendingAgentAction {
  const target = opts.url ? ` on ${safeHost(opts.url)}` : " on the current tab";
  const verb = opts.action === "click" ? "Click" : `Type "${opts.value ?? ""}" into`;
  const verifyNote = opts.verifySelector ? `, then check "${opts.verifySelector}"` : "";
  return {
    tool: "BROWSER_NAVIGATE_ACTION",
    summary: `${verb} "${opts.selector}"${target}${verifyNote}`,
    payload: opts,
  };
}

export interface FormField {
  selector: string;
  value: string;
}

/**
 * Fills multiple fields in one confirmed step (rather than one approval
 * dialog per field), optionally clicks a submit element, and optionally
 * verifies the outcome - e.g. a "signed up successfully" message appearing.
 */
export function browserFormFillAction(opts: {
  fields: FormField[];
  submitSelector?: string;
  url?: string;
  verifySelector?: string;
  verifyText?: string;
}): PendingAgentAction {
  const target = opts.url ? ` on ${safeHost(opts.url)}` : " on the current tab";
  const fieldCount = opts.fields.length;
  const submitNote = opts.submitSelector ? ` and submit via "${opts.submitSelector}"` : "";
  const verifyNote = opts.verifySelector ? `, then check "${opts.verifySelector}"` : "";
  return {
    tool: "BROWSER_FORM_FILL",
    summary: `Fill ${fieldCount} field${fieldCount === 1 ? "" : "s"}${target}${submitNote}${verifyNote}`,
    payload: opts,
  };
}

function safeHost(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export interface ScreenshotResult {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Captures the visible viewport of the active tab (not the whole page).
 * Gives the model actual visual grounding, and lets the confirmation
 * dialog show a preview of the real page before an action is approved.
 */
export function browserScreenshotAction(url?: string): PendingAgentAction {
  const target = url ? ` on ${safeHost(url)}` : " of the current tab";
  return {
    tool: "BROWSER_SCREENSHOT",
    summary: `Take a screenshot${target}`,
    payload: { url },
  };
}

export interface ScrollResult {
  scrolled: boolean;
  toSelectorFound: boolean | null;
  scrollY: number;
}

/**
 * Scrolls the active tab, either by direction/amount or by bringing a
 * specific element into view. Needed for pages that lazy-load content on
 * scroll - BROWSER_SCRAPE alone only sees what's rendered on initial load.
 */
export function browserScrollAction(opts: {
  url?: string;
  toSelector?: string;
  direction?: "up" | "down";
  amount?: "page" | number;
}): PendingAgentAction {
  const target = opts.url ? ` on ${safeHost(opts.url)}` : " on the current tab";
  const summary = opts.toSelector
    ? `Scroll "${opts.toSelector}" into view${target}`
    : `Scroll ${opts.direction === "up" ? "up" : "down"}${target}`;
  return {
    tool: "BROWSER_SCROLL",
    summary,
    payload: opts,
  };
}

/**
 * NATIVE_FILE_WRITE must run in a page context, triggered directly by a user
 * gesture (e.g. a button click), because showSaveFilePicker requires
 * "transient activation" - it will reject if called from an async chain
 * that isn't traceable back to a click. Call this straight from an onClick
 * handler, not from inside the agent loop. It's still logged to the
 * extension's action log for the audit trail, but the allowlist doesn't
 * apply here since no remote domain is involved - only the user's own
 * filesystem, gated by the browser's native save dialog.
 */
interface FileSystemWritableFileStream {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
}
interface FileSystemFileHandle {
  createWritable(): Promise<FileSystemWritableFileStream>;
}
interface WindowWithFilePicker {
  showSaveFilePicker?: (opts: { suggestedName: string }) => Promise<FileSystemFileHandle>;
}

export async function nativeFileWrite(
  blob: Blob,
  suggestedName: string
): Promise<BridgeResponse<{ written: boolean }>> {
  const anyWindow = window as unknown as WindowWithFilePicker;
  if (!anyWindow.showSaveFilePicker) {
    return { ok: false, error: "File System Access API not supported in this browser" };
  }
  try {
    const handle = await anyWindow.showSaveFilePicker({ suggestedName });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    void callExtension("NATIVE_FILE_WRITE", { suggestedName, size: blob.size });
    return { ok: true, result: { written: true } };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

/**
 * Maps a tool-call event from the chat stream (see ndjsonStreamParser.ts)
 * to the matching PendingAgentAction builder above. Used by ChatPanel when
 * the model autonomously calls one of the agent tools registered in
 * src/lib/agentTools.ts - this is the one place that connects "the model
 * decided to call browserNavigateAction" to "actually build the action
 * object that goes through confirmation, the allowlist, and the cycle cap."
 *
 * Returns null for an unrecognized tool name or a payload missing its
 * required fields - the caller should treat that as a tool error to report
 * back to the model, not silently ignore it.
 */
export function buildPendingActionFromToolCall(toolCall: {
  name: string;
  input: Record<string, unknown>;
}): PendingAgentAction | null {
  const { name, input } = toolCall;

  if (name === "browserScrape") {
    if (typeof input.url !== "string") return null;
    return browserScrapeAction(
      input.url,
      typeof input.selector === "string" ? input.selector : undefined,
      input.mode === "html" ? "html" : "text"
    );
  }

  if (name === "browserNavigateAction") {
    if (typeof input.selector !== "string" || (input.action !== "click" && input.action !== "type")) {
      return null;
    }
    return browserNavigateAction({
      selector: input.selector,
      action: input.action,
      value: typeof input.value === "string" ? input.value : undefined,
      url: typeof input.url === "string" ? input.url : undefined,
      verifySelector: typeof input.verifySelector === "string" ? input.verifySelector : undefined,
      verifyText: typeof input.verifyText === "string" ? input.verifyText : undefined,
    });
  }

  if (name === "browserFormFill") {
    if (!Array.isArray(input.fields) || input.fields.length === 0) return null;
    const fields = input.fields as FormField[];
    return browserFormFillAction({
      fields,
      submitSelector: typeof input.submitSelector === "string" ? input.submitSelector : undefined,
      url: typeof input.url === "string" ? input.url : undefined,
      verifySelector: typeof input.verifySelector === "string" ? input.verifySelector : undefined,
      verifyText: typeof input.verifyText === "string" ? input.verifyText : undefined,
    });
  }

  if (name === "browserScreenshot") {
    return browserScreenshotAction(typeof input.url === "string" ? input.url : undefined);
  }

  if (name === "browserScroll") {
    return browserScrollAction({
      url: typeof input.url === "string" ? input.url : undefined,
      toSelector: typeof input.toSelector === "string" ? input.toSelector : undefined,
      direction: input.direction === "up" ? "up" : "down",
      amount: input.amount === "page" ? "page" : typeof input.amount === "number" ? input.amount : "page",
    });
  }

  return null;
}

export interface AllowlistWriteResult {
  ok: boolean;
  domains: string[];
  /** Set when ok is false, for example when the extension did not respond in time. */
  error?: string;
}

export async function getAllowlist(): Promise<string[]> {
  const res = await callExtension<string[]>("ALLOWLIST_GET", {});
  return res.ok && res.result ? res.result : [];
}

/**
 * On failure this returns `{ ok: false, domains: [] }`, NOT the list the
 * caller asked to save. Echoing the requested list back on failure (the
 * previous behavior) made the UI look like a domain had been added when
 * the chrome.storage.local write never happened, which is backwards: the
 * one time a caller most needs to know something went wrong was the one
 * time this stayed silent.
 */
export async function setAllowlist(domains: string[]): Promise<AllowlistWriteResult> {
  const res = await callExtension<string[]>("ALLOWLIST_SET", { domains });
  if (res.ok && res.result) return { ok: true, domains: res.result };
  return { ok: false, domains: [], error: res.error ?? "Extension did not confirm the save" };
}

export async function addToAllowlist(domain: string): Promise<AllowlistWriteResult> {
  const res = await callExtension<string[]>("ALLOWLIST_ADD", { domain });
  if (res.ok && res.result) return { ok: true, domains: res.result };
  return { ok: false, domains: [], error: res.error ?? "Extension did not confirm the save" };
}

export interface ExtensionLogEntry {
  type: AgentTool;
  payload: Record<string, unknown>;
  ok: boolean;
  result?: unknown;
  error?: string;
  timestamp: number;
}

export async function getExtensionLog(): Promise<ExtensionLogEntry[]> {
  const res = await callExtension<ExtensionLogEntry[]>("LOG_GET", {});
  return res.ok && res.result ? res.result : [];
}

export async function clearExtensionLog(): Promise<void> {
  await callExtension("LOG_CLEAR", {});
}
