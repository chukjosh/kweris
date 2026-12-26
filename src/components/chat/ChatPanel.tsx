"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import kwerisIcon from "../../app/icon.png";
import { useWorkspaceStore, type ArtifactType } from "@/store/useWorkspaceStore";
import { ArtifactStreamParser } from "@/lib/artifactParser";
import { NdjsonStreamParser, type ToolCallEvent } from "@/lib/ndjsonStreamParser";
import type { SearchProvider } from "@/lib/searchProviders";
import { buildPendingActionFromToolCall } from "@/lib/extensionBridge";
import { runAgentStep } from "@/lib/agentRunner";
import { Send, Square, Settings, Bot, Wrench, Ghost, Menu, Paperclip, X as XIcon, FileText, Image as ImageIcon, Copy, Check, RotateCcw, GitFork, ChevronRight, Keyboard, Pencil } from "lucide-react";
import { ShortcutsModal } from "./ShortcutsModal";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { PROVIDERS, type Provider } from "@/lib/providers";
import { ThemeToggle } from "./ThemeToggle";
import {
  createConversation,
  getConversation,
  saveMessage,
  saveArtifact,
  type MessageRow,
} from "@/lib/api/conversations";

interface Message {
  role: "user" | "assistant";
  content: string;
}

/**
 * The extended message shape sent to /api/chat once a tool round-trip is
 * in play. Plain {role, content: string} for ordinary turns; the richer
 * assistant/tool shapes are appended mid-conversation after executing a
 * tool call, mirroring exactly what the AI SDK's ModelMessage type expects
 * (validated against a scripted mock model before this was wired in - see
 * git history). These extra shapes are never rendered - they only exist to
 * tell the model what happened.
 */
type WireMessage =
  | { role: "user" | "assistant"; content: string }
  | { role: "assistant"; content: { type: "tool-call"; toolCallId: string; toolName: string; input: unknown }[] }
  | {
      role: "tool";
      content: { type: "tool-result"; toolCallId: string; toolName: string; output: { type: "json"; value: unknown } }[];
    };

// Backstop against a runaway back-and-forth independent of the store's own
// 10-action cap (runAgentStep enforces that one) - this bounds how many
// /api/chat round-trips a single user message can trigger, even if every
// round is just the model retrying after a capped-out error.
const MAX_TOOL_ROUNDS = 8;

/** Human-readable status line for a server-executed tool that already ran
 *  automatically (currently just webSearch) - purely cosmetic, shown so
 *  the user can see the model looked something up, same spirit as the
 *  "🔧 Calling..." lines for browser tools but without an approve/deny
 *  step, since nothing here touched the user's actual browser. */
function describeAutoTool(name: string): string {
  if (name === "webSearch") return "Searched the web";
  return `Used ${name}`;
}

function MessageContent({ content }: { content: string }) {
  const cleaned = content
    .replace(/<artifact\b[^>]*title="([^"]*)"[^>]*>[\s\S]*?<\/artifact>/gi, "\n\n[[ARTIFACT:$1]]\n\n")
    .replace(/<artifact\b[^>]*>[\s\S]*?<\/artifact>/gi, "\n\n[[ARTIFACT:Artifact]]\n\n")
    .replace(/<artifact\b[^>]*title="([^"]*)"[^>]*>[\s\S]*$/gi, "\n\n[[ARTIFACT:$1 (generating...)]]\n\n")
    .replace(/<artifact\b[^>]*>[\s\S]*$/gi, "\n\n[[ARTIFACT:Generating artifact...]]\n\n");
  const parts = cleaned.split(/(^🔧[^\n]*$|\[\[ARTIFACT:[^\]]+\]\])/gm);
  return (
    <>
      {parts.map((part, idx) => {
        const trimmed = part.trim();
        if (!trimmed) return null;
        const artMatch = trimmed.match(/^\[\[ARTIFACT:([^\]]+)\]\]$/);
        if (artMatch) {
          const title = artMatch[1];
          return (
            <button
              key={idx}
              type="button"
              onClick={() => {
                useWorkspaceStore.getState().openWorkspace();
              }}
              className="my-2 w-full text-left flex items-center gap-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3.5 py-2.5 shadow-sm hover:border-neutral-400 dark:hover:border-neutral-500 transition-colors"
            >
              <div className="p-2 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 shrink-0">
                <FileText size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                  {title}
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Click to open in Workspace
                </div>
              </div>
              <ChevronRight size={14} className="text-neutral-400 shrink-0" />
            </button>
          );
        }
        if (trimmed.startsWith("🔧")) {
          const label = trimmed.replace(/^🔧\s*/, "").replace(/_/g, "");
          return (
            <details
              key={idx}
              className="group my-2 rounded-xl border border-neutral-200/80 dark:border-neutral-700/80 bg-neutral-200/50 dark:bg-neutral-900/80 px-3 py-2 text-xs text-neutral-700 dark:text-neutral-300 transition-colors"
            >
              <summary className="cursor-pointer select-none font-medium flex items-center justify-between gap-2 list-none">
                <span className="flex items-center gap-2">
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                  <span>{label}</span>
                </span>
                <ChevronRight size={13} className="text-neutral-400 transition-transform group-open:rotate-90" />
              </summary>
              <div className="mt-2 pt-2 border-t border-neutral-300/50 dark:border-neutral-700/50 text-[11px] text-neutral-500 dark:text-neutral-400">
                Browser / agent tool action executed in session.
              </div>
            </details>
          );
        }
        return (
          <div
            key={idx}
            className="prose prose-sm dark:prose-invert max-w-none break-words leading-relaxed [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_p]:text-sm [&_li]:text-sm [&_table]:block [&_table]:overflow-x-auto [&_table]:w-full [&_table]:border-collapse [&_th]:px-3 [&_th]:py-1.5 [&_td]:px-3 [&_td]:py-1.5 [&_th]:border [&_td]:border [&_th]:border-neutral-300 [&_td]:border-neutral-300 dark:[&_th]:border-neutral-700 dark:[&_td]:border-neutral-700 [&_pre]:overflow-x-auto [&_pre]:rounded-xl"
          >
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{part}</ReactMarkdown>
          </div>
        );
      })}
    </>
  );
}

export function ChatPanel({
  provider,
  apiKey,
  model,
  baseUrl,
  conversationId,
  isTemporary = false,
  agentToolsEnabled = false,
  searchEnabled = false,
  searchProvider,
  searchApiKey,
  onOpenSettings,
  onOpenAgentSettings,
  onOpenSkills,
  onOpenSidebar,
  onConversationCreated,
  onForked,
  pendingInstruction,
  onConsumedInstruction,
}: {
  provider: Provider;
  apiKey: string;
  model?: string;
  baseUrl?: string;
  /** null means "no conversation started yet" - one is created lazily on first send. */
  conversationId: string | null;
  /** When true, nothing from this chat is written to the database - no
   *  conversation row, no messages, no artifacts. Everything still works
   *  (streaming, artifacts rendering) purely in memory for the session. */
  isTemporary?: boolean;
  /** When true, the model can autonomously call the browser-automation
   *  tools (scrape/navigate/form-fill/screenshot/scroll) defined in
   *  src/lib/agentTools.ts. Off by default - see the toggle in Agent
   *  Settings. Every actual action still goes through the same
   *  confirmation dialog, domain allowlist, and cycle cap as manual use;
   *  this flag only controls whether the model is *offered* the tools at
   *  all. */
  agentToolsEnabled?: boolean;
  /** Entirely optional and independent of agentToolsEnabled - when false
   *  (the default) or when searchProvider/searchApiKey are unset, no
   *  search-related fields are even included in the request body, and
   *  /api/chat behaves exactly as if this feature didn't exist. */
  searchEnabled?: boolean;
  searchProvider?: SearchProvider;
  searchApiKey?: string;
  onOpenSettings: () => void;
  onOpenAgentSettings?: () => void;
  onOpenSkills?: () => void;
  /** Mobile-only hamburger button to open the conversation drawer - hidden
   *  at md+ widths where the sidebar is already visible inline. */
  onOpenSidebar?: () => void;
  onConversationCreated?: (id: string) => void;
  onForked?: (id: string) => void;
  pendingInstruction?: string;
  onConsumedInstruction?: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [editingMsgIdx, setEditingMsgIdx] = useState<number | null>(null);
  const [editingMsgText, setEditingMsgText] = useState("");
  const [activeToolStatus, setActiveToolStatus] = useState<string | null>(null);
  const [forkedFrom, setForkedFrom] = useState<{ id: string; title: string | null } | null>(null);
  const [attachments, setAttachments] = useState<{ name: string; kind: "image" | "text"; content: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    startStreamingArtifact,
    appendStreamingArtifact,
    finishStreamingArtifact,
    loadArtifactHistory,
  } = useWorkspaceStore();
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeConversationId = useRef<string | null>(conversationId);

  // No manual "reset state when conversationId changes" logic here - the
  // parent gives this component a `key` that changes on every logical
  // conversation switch (including new-chat-to-new-chat, which shares the
  // same null id), so React remounts it and useState's initial value does
  // the reset for free. That's simpler and more robust than tracking a
  // "previous conversationId" and clearing state manually.
  useEffect(() => {
    activeConversationId.current = conversationId;
    if (!conversationId) {
      loadArtifactHistory([]);
      return;
    }
    const closeVersion = useWorkspaceStore.getState().workspaceCloseVersion;
    let isCurrent = true;
    getConversation(conversationId).then((data) => {
      if (!isCurrent || !data) return;
      setMessages(data.messages.map((m: MessageRow) => ({ role: m.role, content: m.content })));
      setForkedFrom(data.forkedFrom ?? null);
      const loadedArtifacts = data.artifacts.map((a) => ({
        id: a.artifactGroupId,
        type: a.type as ArtifactType,
        title: a.title,
        content: a.content,
        language: a.language ?? undefined,
        createdAt: a.createdAt,
      }));
      if (loadedArtifacts.length === 0) {
        for (const m of data.messages) {
          const matches = m.content.matchAll(/<artifact\b([^>]*)>([\s\S]*?)<\/artifact>/gi);
          for (const match of matches) {
            const attrs = match[1];
            const type = (attrs.match(/type="([^"]*)"/i)?.[1] ?? "markdown") as ArtifactType;
            const title = attrs.match(/title="([^"]*)"/i)?.[1] ?? "Artifact";
            const id = attrs.match(/id="([^"]*)"/i)?.[1] ?? crypto.randomUUID();
            const language = attrs.match(/language="([^"]*)"/i)?.[1];
            loadedArtifacts.push({
              id,
              type,
              title,
              content: match[2].trim(),
              language,
              createdAt: m.createdAt,
            });
          }
        }
      }
      loadArtifactHistory(loadedArtifacts, closeVersion);
    });
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  const handleCopy = async (text: string, idx: number) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  const handleRetry = (assistantIdx: number) => {
    if (isLoading) return;
    for (let i = assistantIdx - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        void send(messages[i].content);
        break;
      }
    }
  };

  const handleFork = async (upToIdx: number) => {
    const slice = messages.slice(0, upToIdx + 1);
    if (slice.length === 0) return;
    const firstUser = slice.find((m) => m.role === "user")?.content ?? "Forked chat";
    const created = await createConversation({
      title: `Fork: ${firstUser.slice(0, 50)}`,
      provider,
      model: model || PROVIDERS[provider].defaultModel,
      forkedFromId: activeConversationId.current,
    });
    for (const msg of slice) {
      await saveMessage(created.id, msg.role, msg.content);
    }
    onForked?.(created.id);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const loaded: { name: string; kind: "image" | "text"; content: string }[] = [];
    for (const file of files) {
      if (file.type.startsWith("image/")) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ""));
          reader.readAsDataURL(file);
        });
        loaded.push({ name: file.name, kind: "image", content: dataUrl });
      } else {
        const text = await file.text();
        loaded.push({ name: file.name, kind: "text", content: text });
      }
    }
    setAttachments((prev) => [...prev, ...loaded]);
    e.target.value = "";
  };

  async function send(text: string, baseMessages?: Message[]) {
    if ((!text.trim() && attachments.length === 0) || isLoading) return;
    if (!apiKey && !PROVIDERS[provider].keyOptional) {
      onOpenSettings();
      return;
    }

    const attachmentBlocks = attachments.map((a) =>
      a.kind === "image"
        ? `[Attached image: ${a.name}]\n${a.content}`
        : `[Attached file: ${a.name}]\n\`\`\`\n${a.content}\n\`\`\``
    );
    const fullText = [text.trim(), ...attachmentBlocks].filter(Boolean).join("\n\n");
    const displayText = text.trim() || attachments.map((a) => `[${a.name}]`).join(", ");

    // Lazily create the conversation on first message so empty chats never
    // clutter the sidebar. Skipped entirely for temporary chats - convId
    // stays null for the whole session, so nothing below that's gated on
    // `convId` ever fires.
    let convId = activeConversationId.current;
    if (!convId && !isTemporary) {
      const created = await createConversation({
        title: displayText.slice(0, 60),
        provider,
        model: model || PROVIDERS[provider].defaultModel,
      });
      convId = created.id;
      activeConversationId.current = convId;
      onConversationCreated?.(convId);
    }

    const nextMessages: Message[] = [...(baseMessages ?? messages), { role: "user", content: fullText }];
    setMessages(nextMessages);
    setInput("");
    setAttachments([]);
    setIsLoading(true);
    if (convId) void saveMessage(convId, "user", fullText);

    let assistantText = "";
    setMessages((m) => [...m, { role: "assistant", content: "" }]);

    const appendToBubble = (chunk: string) => {
      assistantText += chunk;
      setMessages((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { role: "assistant", content: assistantText };
        return copy;
      });
    };

    // One long-lived artifact parser for the whole turn, across every
    // tool-call round - reused rather than recreated per round since it's
    // safe to keep feeding text into and only needs a single .end() once
    // the entire exchange (all rounds) is actually finished.
    const artifactParser = new ArtifactStreamParser({
      onChatText: (t) => appendToBubble(t),
      onArtifactStart: (meta) => startStreamingArtifact(meta),
      onArtifactChunk: (chunk) => appendStreamingArtifact(chunk),
      onArtifactEnd: () => {
        finishStreamingArtifact();
        const { artifactHistory } = useWorkspaceStore.getState();
        const latest = artifactHistory[artifactHistory.length - 1];
        if (latest && convId) {
          void saveArtifact(convId, {
            artifactGroupId: latest.id,
            type: latest.type,
            title: latest.title,
            content: latest.content,
            language: latest.language,
          });
        }
      },
    });

    /** Runs one /api/chat request, streams its NDJSON response into the
     *  artifact parser (for text) and returns any tool calls the model
     *  made during this step. Throws on a hard request failure (network
     *  error, non-OK response) so the caller's try/catch handles it the
     *  same way for every round. */
    async function runOneRequest(wireMessages: WireMessage[]): Promise<ToolCallEvent[]> {
      const toolCalls: ToolCallEvent[] = [];

      const controller = new AbortController();
      abortRef.current = controller;

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages: wireMessages,
          provider,
          apiKey,
          model,
          baseUrl,
          agentToolsEnabled,
          // Only included when the user has actually turned search on -
          // an unconfigured or disabled search setting sends nothing at
          // all here, same as if this feature didn't exist.
          ...(searchEnabled && searchProvider && searchApiKey ? { searchProvider, searchApiKey } : {}),
        }),
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error ?? res.statusText);
      }

      const ndjson = new NdjsonStreamParser({
        onText: (t) => artifactParser.push(t),
        onToolCall: (call) => toolCalls.push(call),
        onToolResultAuto: (result) => appendToBubble(`\n\n🔍 _${describeAutoTool(result.name)}_`),
        onError: (msg) => appendToBubble(`\n\n[Error: ${msg}]`),
      });

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        ndjson.push(decoder.decode(value, { stream: true }));
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
      }
      ndjson.end();

      return toolCalls;
    }

    try {
      let wireMessages: WireMessage[] = nextMessages;
      let round = 0;

      while (round < MAX_TOOL_ROUNDS) {
        round++;
        const toolCalls = await runOneRequest(wireMessages);
        if (toolCalls.length === 0) break; // model produced a final answer, nothing left to do

        const toolResultParts: Extract<WireMessage, { role: "tool" }>["content"] = [];

        for (const call of toolCalls) {
          setActiveToolStatus(`Calling ${call.name}…`);
          appendToBubble(`\n\n🔧 _Calling ${call.name}…_`);

          const pendingAction = buildPendingActionFromToolCall(call);
          const output = pendingAction
            ? await runAgentStep(pendingAction)
            : { ok: false, error: `Unrecognized or malformed tool call: ${call.name}` };

          appendToBubble(output.ok ? " ✅" : ` ❌ (${output.error})`);

          toolResultParts.push({
            type: "tool-result",
            toolCallId: call.id,
            toolName: call.name,
            output: { type: "json", value: output },
          });
        }

        wireMessages = [
          ...wireMessages,
          {
            role: "assistant",
            content: toolCalls.map((c) => ({
              type: "tool-call",
              toolCallId: c.id,
              toolName: c.name,
              input: c.input,
            })),
          },
          { role: "tool", content: toolResultParts },
        ];
      }

      artifactParser.end();
    } catch (e) {
      const { isStreamingArtifact, setStreamInterrupted } = useWorkspaceStore.getState();
      if (isStreamingArtifact) {
        // Leave activeArtifactContent as-is (everything received so far) and
        // flag it as interrupted rather than calling .end(), which would
        // otherwise flush a truncated artifact as if it were final.
        setStreamInterrupted(true);
      } else {
        appendToBubble(`\n\n[Connection error: ${(e as Error).message}]`);
        artifactParser.end();
      }
    } finally {
      setIsLoading(false);
      if (assistantText && convId) {
        void saveMessage(convId, "assistant", assistantText);
      }
    }
  }

  // Handle highlight-to-edit / resume-generation: both arrive as a
  // "pendingInstruction" from the parent. Must run in an effect, not during
  // render - send() touches refs and triggers state updates, neither of
  // which is safe to do while React is rendering.
  // send() is an async network operation (not a simple derived setState),
  // triggered whenever the parent hands us a new instruction - the
  // legitimate "synchronize with an external event" case for an effect.
  useEffect(() => {
    if (pendingInstruction && onConsumedInstruction) {
      onConsumedInstruction();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      send(pendingInstruction);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingInstruction]);

  return (
    <div className="h-full w-full flex flex-col bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100">
      <div className="h-12 flex items-center justify-between px-3 sm:px-4 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {onOpenSidebar && (
            <button
              onClick={onOpenSidebar}
              className="md:hidden p-1.5 -ml-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 shrink-0"
              aria-label="Open conversations"
            >
              <Menu size={18} />
            </button>
          )}
          <Image
            src={kwerisIcon}
            alt=""
            width={24}
            height={24}
            className="size-6 shrink-0 rounded-md"
          />
          <span className="font-semibold text-sm truncate">Kweris</span>
          {isTemporary && (
            <span className="flex items-center gap-1 text-[11px] font-medium text-neutral-500 bg-neutral-100 dark:bg-neutral-800 rounded-full px-2 py-0.5 shrink-0">
              <Ghost size={11} /> Temporary
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <ThemeToggle />
          {onOpenSkills && (
            <button
              onClick={onOpenSkills}
              className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
              aria-label="Skills"
              title="Skills"
            >
              <Wrench size={16} />
            </button>
          )}
          {onOpenAgentSettings && (
            <button
              onClick={onOpenAgentSettings}
              className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
              aria-label="Agent settings"
              title="Agent settings"
            >
              <Bot size={16} />
            </button>
          )}
          <button
            onClick={() => setShortcutsOpen(true)}
            className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label="Shortcuts and commands"
            title="Shortcuts & commands"
          >
            <Keyboard size={16} />
          </button>
          <button
            onClick={onOpenSettings}
            className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label="Settings"
          >
            <Settings size={16} />
          </button>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3 scroll-smooth">
        {forkedFrom && (
          <div className="mx-auto w-fit max-w-[90%] flex items-center gap-1.5 rounded-full border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-1 text-xs text-neutral-500 dark:text-neutral-400">
            <GitFork size={12} />
            {forkedFrom.title ? (
              <span>
                Forked from <span className="font-medium text-neutral-700 dark:text-neutral-200">&ldquo;{forkedFrom.title}&rdquo;</span>
              </span>
            ) : (
              <span className="italic">Forked from a deleted chat</span>
            )}
          </div>
        )}
        {messages.length === 0 && (
          <div className="text-sm text-neutral-400 mt-8 text-center">
            {isTemporary
              ? "This chat won't be saved - nothing here will appear in your history or exports."
              : "Ask for anything - code, documents, diagrams, or UI. Substantial results open in the workspace panel."}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
            <div
              className={`w-fit max-w-[75%] sm:max-w-[70%] mx-1 rounded-2xl px-4 py-2.5 text-sm shadow-sm break-words ${
                m.role === "user"
                  ? "bg-accent-soft text-accent-foreground border border-accent-border [&_p]:text-accent-foreground [&_a]:text-accent-foreground [&_a]:underline [&_strong]:text-accent-foreground [&_code]:text-accent-foreground"
                  : "bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100 [&_a]:text-blue-600 dark:[&_a]:text-blue-400 [&_a]:underline"
              }`}
            >
              {editingMsgIdx === i ? (
                <div className="space-y-2 min-w-[220px]">
                  <textarea
                    autoFocus
                    rows={3}
                    value={editingMsgText}
                    onChange={(e) => setEditingMsgText(e.target.value)}
                    className="w-full rounded-lg bg-white text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-700 px-2.5 py-1.5 text-sm outline-none resize-y"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      onClick={() => setEditingMsgIdx(null)}
                      className="text-xs px-2.5 py-1 rounded bg-neutral-700 text-white dark:bg-neutral-300 dark:text-neutral-900"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => {
                        const textToSend = editingMsgText.trim();
                        const truncated = messages.slice(0, i);
                        setEditingMsgIdx(null);
                        if (textToSend) void send(textToSend, truncated);
                      }}
                      className="text-xs px-2.5 py-1 rounded bg-emerald-600 text-white"
                    >
                      Save & Resend
                    </button>
                  </div>
                </div>
              ) : m.content ? (
                <MessageContent content={m.content} />
              ) : isLoading && i === messages.length - 1 ? (
                "…"
              ) : (
                ""
              )}
            </div>
            {m.role === "user" && !isLoading && editingMsgIdx !== i && (
              <div className="flex items-center gap-1 mt-1 mx-2 text-neutral-400">
                <button
                  onClick={() => {
                    setEditingMsgIdx(i);
                    setEditingMsgText(m.content);
                  }}
                  aria-label="Edit prompt"
                  title="Edit prompt & restart from here"
                  className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  <Pencil size={12} />
                </button>
              </div>
            )}
            {m.role === "assistant" && m.content && !(isLoading && i === messages.length - 1) && (
              <div className="flex items-center gap-2 mt-1 mx-2 text-neutral-400">
                <button
                  onClick={() => handleCopy(m.content, i)}
                  aria-label="Copy response"
                  title="Copy"
                  className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  {copiedIdx === i ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                </button>
                <button
                  onClick={() => handleRetry(i)}
                  aria-label="Retry response"
                  title="Retry"
                  className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  <RotateCcw size={13} />
                </button>
                <button
                  onClick={() => handleFork(i)}
                  aria-label="Fork conversation from here"
                  title="Fork chat"
                  className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  <GitFork size={13} />
                </button>
              </div>
            )}
            {isLoading && i === messages.length - 1 && (agentToolsEnabled || activeToolStatus) && (
              <div className="mt-1.5 mx-2 flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                <span className="inline-block h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                <span>{activeToolStatus ?? "Agent session active - working on task…"}</span>
              </div>
            )}
          </div>
        ))}
      </div>

      {attachments.length > 0 && (
        <div className="px-3 pt-2 flex flex-wrap gap-1.5 border-t border-neutral-200 dark:border-neutral-800">
          {attachments.map((a, idx) => (
            <span
              key={`${a.name}-${idx}`}
              className="inline-flex items-center gap-1.5 text-xs bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-md px-2 py-1"
            >
              {a.kind === "image" ? <ImageIcon size={12} /> : <FileText size={12} />}
              <span className="max-w-[140px] truncate">{a.name}</span>
              <button
                onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                aria-label={`Remove ${a.name}`}
                className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <XIcon size={12} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="min-h-[62px] box-border p-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center gap-2 shrink-0">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.txt,.md,.csv,.json,.ts,.tsx,.js,.jsx,.py,.html,.css,.xml,.yaml,.yml,.sql,.log"
          onChange={handleFileSelect}
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isLoading}
          className="p-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40"
          aria-label="Attach files or images"
          title="Attach files, documents, or images"
        >
          <Paperclip size={16} />
        </button>
        <textarea
          rows={1}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              const el = e.currentTarget;
              send(input);
              el.style.height = "auto";
            }
          }}
          placeholder="Message the workspace... (Shift+Enter for new line)"
          className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-xl px-3.5 py-2 text-sm leading-5 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 resize-none max-h-40 overflow-y-auto transition-[height] duration-100"
        />
        {isLoading ? (
          <button
            onClick={() => {
              abortRef.current?.abort();
              setIsLoading(false);
              setActiveToolStatus(null);
            }}
            className="p-2 rounded-lg bg-red-600 text-white hover:bg-red-700"
            aria-label="Cancel message"
            title="Stop generating"
          >
            <Square size={16} />
          </button>
        ) : (
          <button
            onClick={() => send(input)}
            className="p-2 rounded-lg bg-accent text-white hover:bg-accent-hover"
            aria-label="Send"
            title="Send message (Enter)"
          >
            <Send size={16} />
          </button>
        )}
      </div>
      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        onUseTemplate={(tpl) => setInput((prev) => (prev ? `${prev}\n${tpl}` : tpl))}
      />
    </div>
  );
}
