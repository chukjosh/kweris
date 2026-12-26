export type Provider =
  | "openai"
  | "anthropic"
  | "google"
  | "mistral"
  | "deepseek"
  | "openrouter"
  | "ollama";

export interface ProviderDef {
  id: Provider;
  label: string;
  defaultModel: string;
  /** Placeholder shown in the model field to hint at other valid options. */
  modelHint: string;
  /** Whether this provider needs a base URL (self-hosted / OpenAI-compatible gateways). */
  needsBaseUrl: boolean;
  defaultBaseUrl?: string;
  /** Ollama runs locally with no real API key; we still collect a dummy value for a uniform UI. */
  keyOptional?: boolean;
  keyPlaceholder: string;
}

export const PROVIDERS: Record<Provider, ProviderDef> = {
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    defaultModel: "claude-sonnet-4-6",
    modelHint: "e.g. claude-sonnet-4-6, claude-opus-4-1",
    needsBaseUrl: false,
    keyPlaceholder: "sk-ant-…",
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    defaultModel: "gpt-4o",
    modelHint: "e.g. gpt-4o, gpt-4.1, o3",
    needsBaseUrl: false,
    keyPlaceholder: "sk-…",
  },
  google: {
    id: "google",
    label: "Google (Gemini)",
    defaultModel: "gemini-2.0-flash",
    modelHint: "e.g. gemini-2.0-flash, gemini-2.5-pro",
    needsBaseUrl: false,
    keyPlaceholder: "AIza…",
  },
  mistral: {
    id: "mistral",
    label: "Mistral",
    defaultModel: "mistral-large-latest",
    modelHint: "e.g. mistral-large-latest, codestral-latest",
    needsBaseUrl: false,
    keyPlaceholder: "…",
  },
  deepseek: {
    id: "deepseek",
    label: "DeepSeek",
    defaultModel: "deepseek-chat",
    modelHint: "e.g. deepseek-chat, deepseek-reasoner",
    needsBaseUrl: false,
    keyPlaceholder: "sk-…",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    defaultModel: "openrouter/auto",
    modelHint: "e.g. anthropic/claude-sonnet-4.6, openai/gpt-4o, meta-llama/llama-3.3-70b",
    needsBaseUrl: false,
    keyPlaceholder: "sk-or-…",
  },
  ollama: {
    id: "ollama",
    label: "Ollama (local)",
    defaultModel: "llama3.2",
    modelHint: "e.g. llama3.2, qwen2.5-coder, deepseek-r1",
    needsBaseUrl: true,
    defaultBaseUrl: "http://localhost:11434/api",
    keyOptional: true,
    keyPlaceholder: "not required for local Ollama",
  },
};

export const PROVIDER_LIST = Object.values(PROVIDERS);
