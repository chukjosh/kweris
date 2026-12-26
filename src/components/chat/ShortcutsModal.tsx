"use client";

import { useEffect, useState } from "react";
import { X, Keyboard, RotateCcw } from "lucide-react";

export interface ShortcutBinding {
  id: string;
  description: string;
  keys: string;
}

const STORAGE_KEY = "kweris-shortcuts-map";

const DEFAULT_SHORTCUTS: ShortcutBinding[] = [
  { id: "new-chat", description: "Start a new chat", keys: "Ctrl+K" },
  { id: "send", description: "Send message", keys: "Enter" },
  { id: "newline", description: "Insert a new line", keys: "Shift+Enter" },
  { id: "close", description: "Close open modal or drawer", keys: "Escape" },
];

export function ShortcutsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
  onUseTemplate?: (template: string) => void;
}) {
  const [shortcuts, setShortcuts] = useState<ShortcutBinding[]>(DEFAULT_SHORTCUTS);
  const [recordingId, setRecordingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setShortcuts(JSON.parse(raw));
    } catch {
      // ignore corrupt storage
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (recordingId) {
        e.preventDefault();
        e.stopPropagation();
        if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;
        const parts: string[] = [];
        if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
        if (e.altKey) parts.push("Alt");
        if (e.shiftKey) parts.push("Shift");
        const keyLabel = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
        parts.push(keyLabel);
        const combo = parts.join("+");
        const next = shortcuts.map((s) => (s.id === recordingId ? { ...s, keys: combo } : s));
        setShortcuts(next);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        setRecordingId(null);
        return;
      }
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, recordingId, shortcuts, onClose]);

  if (!open) return null;

  const resetDefaults = () => {
    setShortcuts(DEFAULT_SHORTCUTS);
    localStorage.removeItem(STORAGE_KEY);
    setRecordingId(null);
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-xl w-[92vw] max-w-[460px] mx-4 max-h-[85vh] shadow-xl flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <Keyboard size={16} />
            <h2 className="font-semibold text-sm">Keyboard Shortcuts</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close shortcuts"
            title="Close"
            className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X size={15} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-3">
          <p className="text-xs text-neutral-500">
            Click <strong>Remap</strong> and press any key combination to customize a shortcut.
          </p>

          <div className="space-y-1.5">
            {shortcuts.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 text-xs border border-neutral-200 dark:border-neutral-800 rounded-lg px-3 py-2"
              >
                <span className="text-neutral-700 dark:text-neutral-300">{s.description}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <kbd className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 font-mono text-[11px]">
                    {recordingId === s.id ? "Press keys..." : s.keys}
                  </kbd>
                  <button
                    onClick={() => setRecordingId(recordingId === s.id ? null : s.id)}
                    className="text-[11px] px-2 py-0.5 rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    title="Remap shortcut"
                  >
                    {recordingId === s.id ? "Cancel" : "Remap"}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 flex justify-end">
            <button
              onClick={resetDefaults}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              title="Reset all shortcuts to defaults"
            >
              <RotateCcw size={12} /> Reset to defaults
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
