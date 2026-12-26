"use client";

import { useState } from "react";
import { PROVIDER_LIST, PROVIDERS, type Provider } from "@/lib/providers";
import { X, Eye, EyeOff } from "lucide-react";

export interface ProviderConfig {
  provider: Provider;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export function SettingsModal({
  open,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  initial: ProviderConfig;
  onClose: () => void;
  onSave: (config: ProviderConfig) => void;
}) {
  const [provider, setProvider] = useState<Provider>(initial.provider);
  const [apiKey, setApiKey] = useState(initial.apiKey);
  const [model, setModel] = useState(initial.model || PROVIDERS[initial.provider].defaultModel);
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl || PROVIDERS[initial.provider].defaultBaseUrl || "");
  const [showKey, setShowKey] = useState(false);

  // Reset model/baseUrl to sensible defaults when the provider actually
  // changes - using React's "adjusting state when a prop changes" pattern
  // (compare-and-update during render) rather than an effect, since an
  // effect keyed on `provider` would also fire once on mount and clobber
  // the initial values passed in.
  const [prevProvider, setPrevProvider] = useState(provider);
  if (provider !== prevProvider) {
    const def = PROVIDERS[provider];
    setPrevProvider(provider);
    setModel((prev) => (prev && prev !== PROVIDERS[prevProvider].defaultModel ? prev : def.defaultModel));
    setBaseUrl(def.defaultBaseUrl || "");
  }

  if (!open) return null;

  const def = PROVIDERS[provider];

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-xl p-5 w-[92vw] max-w-[400px] mx-4 shadow-xl space-y-4 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm">Provider settings</h2>
          <button
            onClick={onClose}
            aria-label="Close settings"
            title="Close"
            className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X size={15} />
          </button>
        </div>
        <p className="text-xs text-neutral-500">
          Your API key is stored only in this browser&apos;s local storage and sent directly
          to your own /api/chat route, which forwards it to the provider for a single
          request. It is never persisted server-side.
        </p>

        <div className="space-y-1">
          <label className="text-xs font-medium">Provider</label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value as Provider)}
            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          >
            {PROVIDER_LIST.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium">Model</label>
          <input
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder={def.defaultModel}
            className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
          <p className="text-[11px] text-neutral-400">{def.modelHint}</p>
        </div>

        {def.needsBaseUrl && (
          <div className="space-y-1">
            <label className="text-xs font-medium">Base URL</label>
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={def.defaultBaseUrl}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-md px-2 py-1.5 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
            <p className="text-[11px] text-neutral-400">
              Point this at your local Ollama daemon, or a remote OpenAI-compatible
              gateway if you&apos;ve got one.
            </p>
          </div>
        )}

        <div className="space-y-1">
          <label className="text-xs font-medium">
            API key {def.keyOptional && <span className="text-neutral-400 font-normal">(optional)</span>}
          </label>
          <div className="relative flex items-center">
            <input
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={def.keyPlaceholder}
              className="w-full border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-md pl-2 pr-8 py-1.5 text-sm focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              aria-label={showKey ? "Hide API key" : "Show API key"}
              title={showKey ? "Hide API key" : "Show API key"}
              className="absolute right-2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
            >
              {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="text-sm px-3 py-1.5 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800">
            Cancel
          </button>
          <button
            onClick={() => onSave({ provider, apiKey, model: model || def.defaultModel, baseUrl })}
            className="text-sm px-3 py-1.5 rounded-md bg-accent text-white hover:bg-accent-hover"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
