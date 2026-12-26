"use client";

import { useEffect, useState } from "react";
import { SplitLayout } from "@/components/panels/SplitLayout";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { WorkspacePanel } from "@/components/workspace/WorkspacePanel";
import { SettingsModal, ProviderConfig } from "@/components/chat/SettingsModal";
import { ConversationSidebar } from "@/components/chat/ConversationSidebar";
import { AgentConfirmDialog } from "@/components/agent/AgentConfirmDialog";
import { AgentPanel } from "@/components/agent/AgentPanel";
import { AgentCapBanner } from "@/components/agent/AgentCapBanner";
import { SkillsPanel } from "@/components/chat/SkillsPanel";
import { PROVIDERS } from "@/lib/providers";
import { useAgentToolsStore } from "@/store/useAgentToolsStore";
import { useSearchStore } from "@/store/useSearchStore";

const STORAGE_KEY = "kweris-provider-config";

export default function Home() {
  const [config, setConfig] = useState<ProviderConfig>({
    provider: "anthropic",
    apiKey: "",
    model: PROVIDERS.anthropic.defaultModel,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [agentPanelOpen, setAgentPanelOpen] = useState(false);
  const [skillsPanelOpen, setSkillsPanelOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [pendingInstruction, setPendingInstruction] = useState<string | undefined>();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [isTemporary, setIsTemporary] = useState(false);
  const [sidebarRefreshKey, setSidebarRefreshKey] = useState(0);
  const agentToolsEnabled = useAgentToolsStore((s) => s.enabled);
  const initAgentToolsStore = useAgentToolsStore((s) => s.init);
  const searchEnabled = useSearchStore((s) => s.enabled);
  const searchProvider = useSearchStore((s) => s.provider);
  const searchApiKey = useSearchStore((s) => s.apiKey);
  const initSearchStore = useSearchStore((s) => s.init);
  // The ChatPanel remount key. Deliberately NOT derived from conversationId
  // directly - conversationId also changes when a conversation is lazily
  // created mid-send (see ChatPanel's onConversationCreated), and remounting
  // then would abort the in-flight stream and drop the response being
  // typed. This only changes on explicit navigation: starting a new chat
  // (normal or temporary) or selecting a different existing conversation.
  const [activeChatKey, setActiveChatKey] = useState("new-0");
  const [newChatNonce, setNewChatNonce] = useState(0);

  // localStorage isn't available during server rendering, so this has to
  // run as a client-only effect rather than during render (unlike the
  // render-time state adjustments used elsewhere in this app).
  useEffect(() => {
    initAgentToolsStore();
    initSearchStore();
    const params = new URLSearchParams(window.location.search);
    const chatParam = params.get("chat");
    if (chatParam) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConversationId(chatParam);
      setActiveChatKey(`conv-${chatParam}`);
    }

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        setConfig(JSON.parse(saved));
      } catch {
        // ignore corrupt local storage
      }
    } else {
      setSettingsOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveConfig = (c: ProviderConfig) => {
    setConfig(c);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(c));
    setSettingsOpen(false);
  };

  const handleHighlightEdit = (selectedText: string, instruction: string) => {
    const prompt = `[SYSTEM CONTEXT]: The user has highlighted the following text inside the active document: "${selectedText}". Change this specific text according to their instruction: "${instruction}". Rewrite the entire artifact code reflecting only this surgical change.`;
    setPendingInstruction(prompt);
  };

  const handleResume = (partialContent: string) => {
    const prompt = `[SYSTEM CONTEXT]: Generation of the artifact was interrupted mid-stream. Here is everything that was received before the connection dropped:\n\n---\n${partialContent}\n---\n\nRegenerate the complete artifact from scratch, wrapped in the same <artifact> tag format, making sure it is fully complete this time.`;
    setPendingInstruction(prompt);
  };

  const syncChatUrl = (id: string | null) => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("chat", id);
    else url.searchParams.delete("chat");
    window.history.replaceState({}, "", url.toString());
  };

  const startNewChat = () => {
    const next = newChatNonce + 1;
    setNewChatNonce(next);
    setActiveChatKey(`new-${next}`);
    setConversationId(null);
    setIsTemporary(false);
    syncChatUrl(null);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        startNewChat();
      } else if (e.key === "Escape") {
        setSettingsOpen(false);
        setAgentPanelOpen(false);
        setSkillsPanelOpen(false);
        setMobileSidebarOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newChatNonce]);

  const startTemporaryChat = () => {
    const next = newChatNonce + 1;
    setNewChatNonce(next);
    setActiveChatKey(`new-${next}`);
    setConversationId(null);
    setIsTemporary(true);
    syncChatUrl(null);
  };

  const selectConversation = (id: string) => {
    setConversationId(id);
    setIsTemporary(false);
    setActiveChatKey(id);
    syncChatUrl(id);
  };

  return (
    <main className="h-screen w-screen overflow-hidden flex flex-col bg-white dark:bg-neutral-950">
      <AgentCapBanner />
      <div className="flex-1 min-h-0 flex">
        <ConversationSidebar
          activeId={conversationId}
          onSelect={selectConversation}
          onNew={startNewChat}
          onNewTemporary={startTemporaryChat}
          refreshKey={sidebarRefreshKey}
          mobileOpen={mobileSidebarOpen}
          onMobileClose={() => setMobileSidebarOpen(false)}
        />
        <div className="flex-1 min-w-0">
          <SplitLayout
            chat={
              <ChatPanel
                key={activeChatKey}
                provider={config.provider}
                apiKey={config.apiKey}
                model={config.model}
                baseUrl={config.baseUrl}
                conversationId={conversationId}
                isTemporary={isTemporary}
                agentToolsEnabled={agentToolsEnabled}
                searchEnabled={searchEnabled}
                searchProvider={searchProvider}
                searchApiKey={searchApiKey}
                onOpenSettings={() => setSettingsOpen(true)}
                onOpenAgentSettings={() => setAgentPanelOpen(true)}
                onOpenSkills={() => setSkillsPanelOpen(true)}
                onOpenSidebar={() => setMobileSidebarOpen(true)}
                onConversationCreated={(id) => {
                  setConversationId(id);
                  setSidebarRefreshKey((k) => k + 1);
                  syncChatUrl(id);
                }}
                onForked={(id) => {
                  selectConversation(id);
                  setSidebarRefreshKey((k) => k + 1);
                }}
                pendingInstruction={pendingInstruction}
                onConsumedInstruction={() => setPendingInstruction(undefined)}
              />
            }
            workspace={<WorkspacePanel onHighlightEdit={handleHighlightEdit} onResume={handleResume} />}
          />
        </div>
      </div>
      <SettingsModal
        open={settingsOpen}
        initial={config}
        onClose={() => setSettingsOpen(false)}
        onSave={saveConfig}
      />
      <AgentPanel open={agentPanelOpen} onClose={() => setAgentPanelOpen(false)} />
      <SkillsPanel open={skillsPanelOpen} onClose={() => setSkillsPanelOpen(false)} />
      <AgentConfirmDialog />
    </main>
  );
}
