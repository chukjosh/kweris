"use client";

import { useEffect, useState } from "react";
import {
  checkExtensionConnection,
  getAllowlist,
  setAllowlist,
  getExtensionLog,
  clearExtensionLog,
  type ExtensionLogEntry,
} from "@/lib/extensionBridge";
import { useAgentToolsStore } from "@/store/useAgentToolsStore";
import { useSearchStore } from "@/store/useSearchStore";
import { SEARCH_PROVIDER_LIST, SEARCH_PROVIDERS } from "@/lib/searchProviders";
import { X, Plus, Trash2, CheckCircle2, XCircle, RefreshCw, ExternalLink, Pencil, Check } from "lucide-react";

export function AgentPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [connected, setConnected] = useState(false);
  const [domains, setDomains] = useState<string[]>([]);
  const [newDomain, setNewDomain] = useState("");
  const [log, setLog] = useState<ExtensionLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [allowlistError, setAllowlistError] = useState<string | null>(null);
  const [editingDomain, setEditingDomain] = useState<string | null>(null);
  const [editingDomainValue, setEditingDomainValue] = useState("");
  const { enabled: toolsEnabled, setEnabled: setToolsEnabled, init: initToolsStore } = useAgentToolsStore();
  const search = useSearchStore();

  useEffect(() => {
    initToolsStore();
    search.init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = async () => {
    setLoading(true);
    const [isConnected, list, entries] = await Promise.all([
      checkExtensionConnection(),
      getAllowlist(),
      getExtensionLog(),
    ]);
    setConnected(isConnected);
    setDomains(list);
    setLog(entries.slice().reverse());
    setLoading(false);
  };

  useEffect(() => {
    if (!open) return;
    void (async () => {
      await refresh();
    })();
  }, [open]);

  if (!open) return null;

  const addDomain = async () => {
    const cleaned = newDomain.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
    if (!cleaned) return;
    const result = await setAllowlist([...domains, cleaned]);
    if (result.ok) {
      setDomains(result.domains);
      setNewDomain("");
      setAllowlistError(null);
    } else {
      setAllowlistError(`Could not save: ${result.error}`);
    }
  };

  const removeDomain = async (d: string) => {
    const result = await setAllowlist(domains.filter((x) => x !== d));
    if (result.ok) {
      setDomains(result.domains);
      setAllowlistError(null);
    } else {
      setAllowlistError(`Could not save: ${result.error}`);
    }
  };

  const startEditDomain = (d: string) => {
    setEditingDomain(d);
    setEditingDomainValue(d);
  };

  const saveEditDomain = async () => {
    if (!editingDomain) return;
    const cleaned = editingDomainValue.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0];
    if (!cleaned) {
      setEditingDomain(null);
      return;
    }
    if (cleaned !== editingDomain && domains.includes(cleaned)) {
      setAllowlistError(`"${cleaned}" is already in the allowlist.`);
      return;
    }
    const next = domains.map((x) => (x === editingDomain ? cleaned : x));
    const result = await setAllowlist(next);
    if (result.ok) {
      setDomains(result.domains);
      setAllowlistError(null);
      setEditingDomain(null);
    } else {
      setAllowlistError(`Could not save: ${result.error}`);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-xl w-[92vw] max-w-[520px] mx-4 max-h-[85vh] shadow-xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b border-neutral-200 dark:border-neutral-800">
          <div>
            <h2 className="font-semibold text-sm">Agent settings</h2>
            <div className="flex items-center gap-1.5 mt-1">
              {connected ? (
                <CheckCircle2 size={13} className="text-emerald-600" />
              ) : (
                <XCircle size={13} className="text-neutral-400" />
              )}
              <span className="text-xs text-neutral-500">
                {connected ? "Extension connected" : "Extension not detected"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={refresh} className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800" aria-label="Refresh">
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>
            <button onClick={onClose} className="p-1.5 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800" aria-label="Close">
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-5">
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase text-neutral-500 tracking-wide">
                Web search <span className="font-normal normal-case text-neutral-400">(optional)</span>
              </h3>
              <button
                onClick={() => search.setConfig({ ...search, enabled: !search.enabled })}
                role="switch"
                aria-checked={search.enabled}
                className={`w-9 h-5 rounded-full transition-colors relative shrink-0 ${
                  search.enabled ? "bg-emerald-600" : "bg-neutral-300 dark:bg-neutral-700"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    search.enabled ? "translate-x-4" : ""
                  }`}
                />
              </button>
            </div>
            <p className="text-xs text-neutral-400">
              Lets the model look things up on the web using a search API key of your own -
              separate from the browser-automation tools below, and doesn&apos;t touch your actual
              browser tab. Runs automatically without a confirmation prompt once turned on,
              since it&apos;s just a lookup, not an action on a real page. Nothing else in Kweris
              depends on this being set up; leave it off if you don&apos;t want it.
            </p>
            {search.enabled && (
              <div className="space-y-2 pt-1">
                <div className="flex gap-2">
                  <select
                    value={search.provider}
                    onChange={(e) =>
                      search.setConfig({ ...search, provider: e.target.value as typeof search.provider })
                    }
                    className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-md px-2 py-1.5 text-sm"
                  >
                    {SEARCH_PROVIDER_LIST.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="password"
                    value={search.apiKey}
                    onChange={(e) => search.setConfig({ ...search, apiKey: e.target.value })}
                    placeholder={SEARCH_PROVIDERS[search.provider].keyPlaceholder}
                    className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-md px-2 py-1.5 text-sm"
                  />
                </div>
                <a
                  href={SEARCH_PROVIDERS[search.provider].signupUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                >
                  Get a {SEARCH_PROVIDERS[search.provider].label} API key <ExternalLink size={11} />
                </a>
              </div>
            )}
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase text-neutral-500 tracking-wide">
                Autonomous tool use
              </h3>
              <button
                onClick={() => setToolsEnabled(!toolsEnabled)}
                role="switch"
                aria-checked={toolsEnabled}
                className={`w-9 h-5 rounded-full transition-colors relative shrink-0 ${
                  toolsEnabled ? "bg-emerald-600" : "bg-neutral-300 dark:bg-neutral-700"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    toolsEnabled ? "translate-x-4" : ""
                  }`}
                />
              </button>
            </div>
            <p className="text-xs text-neutral-400">
              When on, the model can call the browser tools itself (scrape a page, click, fill
              a form, screenshot, scroll) instead of only running them when you trigger one
              manually. Every action it proposes still needs your approval below and must be on
              an allowed domain - this switch only controls whether the model is offered the
              tools at all.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase text-neutral-500 tracking-wide">
              Domain allowlist
            </h3>
            <p className="text-xs text-neutral-400">
              The agent can only act on domains you approve here - checked independently by
              the extension itself, even if a page tries to route around it.
            </p>
            <div className="flex gap-2">
              <input
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addDomain()}
                placeholder="example.com"
                className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-md px-2 py-1.5 text-sm"
              />
              <button
                onClick={addDomain}
                className="px-2.5 rounded-md bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 flex items-center gap-1 text-sm"
              >
                <Plus size={14} /> Add
              </button>
            </div>
            {allowlistError && <p className="text-xs text-red-500">{allowlistError}</p>}
            <ul className="space-y-1">
              {domains.length === 0 && (
                <li className="text-xs text-neutral-400 italic">No domains allowed yet.</li>
              )}
              {domains.map((d) => (
                <li
                  key={d}
                  className="flex items-center justify-between gap-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-md px-2.5 py-1.5 text-sm"
                >
                  {editingDomain === d ? (
                    <>
                      <input
                        autoFocus
                        value={editingDomainValue}
                        onChange={(e) => setEditingDomainValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveEditDomain();
                          if (e.key === "Escape") setEditingDomain(null);
                        }}
                        className="flex-1 min-w-0 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-600 rounded px-1.5 py-0.5 text-sm outline-none"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button onClick={saveEditDomain} aria-label={`Save ${d}`}>
                          <Check size={13} className="text-emerald-600" />
                        </button>
                        <button onClick={() => setEditingDomain(null)} aria-label="Cancel edit">
                          <X size={13} className="text-neutral-400" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="truncate">{d}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button onClick={() => startEditDomain(d)} aria-label={`Edit ${d}`}>
                          <Pencil size={13} className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200" />
                        </button>
                        <button onClick={() => removeDomain(d)} aria-label={`Remove ${d}`}>
                          <Trash2 size={13} className="text-neutral-400 hover:text-red-500" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase text-neutral-500 tracking-wide">
                Action log
              </h3>
              <button
                onClick={async () => {
                  await clearExtensionLog();
                  setLog([]);
                }}
                className="text-xs text-neutral-400 hover:text-red-500"
              >
                Clear
              </button>
            </div>
            <ul className="space-y-1.5 max-h-56 overflow-y-auto">
              {log.length === 0 && (
                <li className="text-xs text-neutral-400 italic">No actions yet.</li>
              )}
              {log.map((entry, i) => (
                <li
                  key={i}
                  className="text-xs border border-neutral-200 dark:border-neutral-700 rounded-md px-2.5 py-2 flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{entry.type.replaceAll("_", " ")}</span>
                    <span className={entry.ok ? "text-emerald-600" : "text-red-500"}>
                      {entry.ok ? "ok" : entry.error || "failed"}
                    </span>
                  </div>
                  <span className="text-neutral-400">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
