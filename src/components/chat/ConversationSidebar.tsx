"use client";

import { useEffect, useState } from "react";
import {
  listConversations,
  deleteConversation,
  renameConversation,
  pinConversation,
  exportConversationUrl,
  exportAllUrl,
  type ConversationRow,
} from "@/lib/api/conversations";
import { Plus, Trash2, Download, PanelLeftClose, PanelLeftOpen, Pencil, Check, X as XIcon, Ghost, Search, MoreVertical, Pin } from "lucide-react";

export function ConversationSidebar({
  activeId,
  onSelect,
  onNew,
  onNewTemporary,
  refreshKey,
  mobileOpen,
  onMobileClose,
}: {
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onNewTemporary: () => void;
  /** Bump this from the parent whenever a conversation is created/updated to force a refetch. */
  refreshKey: number;
  /** Controls visibility on narrow (mobile) viewports, where the sidebar
   *  renders as a slide-over drawer with a backdrop instead of an inline
   *  column. Ignored at md+ widths, where the sidebar is always visible
   *  (subject to the desktop collapse toggle below). */
  mobileOpen: boolean;
  onMobileClose: () => void;
}) {
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [collapsed, setCollapsed] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [menuId, setMenuId] = useState<string | null>(null);

  useEffect(() => {
    listConversations().then(setConversations);
  }, [refreshKey]);

  useEffect(() => {
    if (!menuId) return;
    const close = () => setMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menuId]);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteConversation(id);
    setConversations((c) => c.filter((conv) => conv.id !== id));
    if (id === activeId) onNew();
  };

  const startEdit = (c: ConversationRow, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(c.id);
    setEditingTitle(c.title);
  };

  const commitEdit = async (id: string) => {
    const title = editingTitle.trim();
    setEditingId(null);
    if (!title) return;
    setConversations((c) => c.map((conv) => (conv.id === id ? { ...conv, title } : conv)));
    await renameConversation(id, title);
  };

  const cancelEdit = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingId(null);
  };

  const handlePin = async (c: ConversationRow, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextPinned = !c.pinned;
    setMenuId(null);
    await pinConversation(c.id, nextPinned);
    setConversations((prev) => {
      const updated = prev.map((conv) => (conv.id === c.id ? { ...conv, pinned: nextPinned } : conv));
      return [...updated].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
    });
  };

  const select = (id: string) => {
    onSelect(id);
    onMobileClose();
  };

  // Desktop collapse (icon rail) - unrelated to the mobile drawer above;
  // both can be true/false independently.
  if (collapsed) {
    return (
      <div className="hidden md:flex w-10 border-r border-neutral-200 dark:border-neutral-800 flex-col items-center py-2">
        <button
          onClick={() => setCollapsed(false)}
          className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
          aria-label="Expand sidebar"
        >
          <PanelLeftOpen size={16} />
        </button>
      </div>
    );
  }

  const body = (
    <div className="w-64 sm:w-72 md:w-64 h-full border-r border-neutral-200 dark:border-neutral-800 flex flex-col bg-neutral-50 dark:bg-neutral-900">
      <div className="h-12 flex items-center justify-between px-3 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              onNew();
              onMobileClose();
            }}
            className="flex items-center gap-1.5 text-sm font-medium px-2 py-1 rounded hover:bg-accent-soft hover:text-accent-foreground"
          >
            <Plus size={14} /> New chat
          </button>
          <button
            onClick={() => {
              onNewTemporary();
              onMobileClose();
            }}
            className="p-1.5 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800"
            aria-label="Start a temporary chat (not saved)"
            title="Temporary chat - not saved to history"
          >
            <Ghost size={14} />
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={onMobileClose}
            className="md:hidden p-1.5 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800"
            aria-label="Close sidebar"
          >
            <XIcon size={16} />
          </button>
          <button
            onClick={() => setCollapsed(true)}
            className="hidden md:block p-1.5 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose size={16} />
          </button>
        </div>
      </div>

      <div className="px-2 py-1.5 border-b border-neutral-200 dark:border-neutral-800">
        <div className="relative flex items-center">
          <Search size={13} className="absolute left-2 text-neutral-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter conversations..."
            aria-label="Filter conversations"
            className="w-full pl-7 pr-6 py-1 text-xs rounded bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              aria-label="Clear filter"
              className="absolute right-1.5 p-0.5 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-400"
            >
              <XIcon size={12} />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {conversations.length === 0 && (
          <p className="text-xs text-neutral-400 px-3 py-4 text-center">No conversations yet.</p>
        )}
        {(() => {
          const filtered = conversations.filter((c) =>
            c.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
          );
          const pinned = filtered.filter((c) => c.pinned);
          const unpinned = filtered.filter((c) => !c.pinned);
          const renderRow = (c: ConversationRow) => (
            <div
              key={c.id}
              onClick={() => editingId !== c.id && select(c.id)}
              className={`group flex items-center justify-between gap-2 px-3 py-2 mx-1 rounded-md cursor-pointer text-sm ${c.id === activeId
                ? "bg-accent-soft text-accent-foreground ring-1 ring-inset ring-accent-border"
                : "hover:bg-neutral-100 dark:hover:bg-neutral-800/60"
                }`}
            >
              {editingId === c.id ? (
                <input
                  autoFocus
                  value={editingTitle}
                  onChange={(e) => setEditingTitle(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitEdit(c.id);
                    if (e.key === "Escape") cancelEdit();
                  }}
                  className="flex-1 min-w-0 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 border border-neutral-300 dark:border-neutral-600 rounded px-1 text-sm outline-none"
                />
              ) : (
                <span className="truncate">{c.title}</span>
              )}

              <div className="flex items-center gap-1 shrink-0 relative">
                {c.pinned && editingId !== c.id && (
                  <Pin size={12} className="text-neutral-400" aria-label="Pinned" />
                )}
                {editingId === c.id ? (
                  <>
                    <button onClick={() => commitEdit(c.id)} aria-label="Save name" title="Save name">
                      <Check size={13} className="text-emerald-600" />
                    </button>
                    <button onClick={cancelEdit} aria-label="Cancel rename" title="Cancel">
                      <XIcon size={13} className="text-neutral-400" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuId(menuId === c.id ? null : c.id);
                      }}
                      className="p-1 rounded hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-500"
                      aria-label="Conversation options"
                      title="More options"
                    >
                      <MoreVertical size={14} />
                    </button>
                    {menuId === c.id && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-7 z-30 w-40 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 shadow-lg py-1 text-xs"
                      >
                        <button
                          onClick={(e) => handlePin(c, e)}
                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                          <Pin size={12} /> {c.pinned ? "Unpin chat" : "Pin chat"}
                        </button>
                        <button
                          onClick={(e) => {
                            setMenuId(null);
                            startEdit(c, e);
                          }}
                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                          <Pencil size={12} /> Rename
                        </button>
                        <a
                          href={exportConversationUrl(c.id, "json")}
                          download
                          onClick={() => setMenuId(null)}
                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                          <Download size={12} /> Export JSON
                        </a>
                        <a
                          href={exportConversationUrl(c.id, "markdown")}
                          download
                          onClick={() => setMenuId(null)}
                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                          <Download size={12} /> Export Markdown
                        </a>
                        <button
                          onClick={(e) => {
                            setMenuId(null);
                            handleDelete(c.id, e);
                          }}
                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-red-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          );
          return (
            <>
              {pinned.length > 0 && (
                <>
                  <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                    Pinned
                  </div>
                  {pinned.map(renderRow)}
                  {unpinned.length > 0 && (
                    <div className="px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                      Chats
                    </div>
                  )}
                </>
              )}
              {unpinned.map(renderRow)}
            </>
          );
        })()}
      </div>

      <div className="h-[62px] box-border flex items-center justify-between border-t border-neutral-200 dark:border-neutral-800 px-3 shrink-0 text-xs text-neutral-500">
        <span className="flex items-center gap-1.5">
          <Download size={12} /> Export all:
        </span>
        <div className="flex items-center gap-2">
          <a
            href={`${exportAllUrl}?format=json`}
            download
            className="hover:text-neutral-800 dark:hover:text-neutral-200 underline"
            title="Export all data as JSON"
          >
            JSON
          </a>
          <a
            href={`${exportAllUrl}?format=markdown`}
            download
            className="hover:text-neutral-800 dark:hover:text-neutral-200 underline"
            title="Export all data as Markdown"
          >
            Markdown
          </a>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop: always-visible inline column. */}
      <div className="hidden md:block h-full">{body}</div>

      {/* Mobile/tablet: slide-over drawer with backdrop, only when open. */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={onMobileClose}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{body}</div>
        </div>
      )}
    </>
  );
}
