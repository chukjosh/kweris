export interface ConversationRow {
  id: string;
  title: string;
  provider: string;
  model: string;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MessageRow {
  id: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
}

export interface ArtifactRow {
  id: string;
  artifactGroupId: string;
  conversationId: string;
  type: string;
  title: string;
  content: string;
  language?: string | null;
  createdAt: number;
}

export async function listConversations(): Promise<ConversationRow[]> {
  const res = await fetch("/api/conversations");
  if (!res.ok) return [];
  return res.json();
}

export async function createConversation(opts: {
  title?: string;
  provider: string;
  model: string;
  forkedFromId?: string | null;
}): Promise<ConversationRow> {
  const res = await fetch("/api/conversations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(opts),
  });
  return res.json();
}

export async function getConversation(id: string): Promise<{
  conversation: ConversationRow;
  messages: MessageRow[];
  artifacts: ArtifactRow[];
  forkedFrom?: { id: string; title: string | null } | null;
} | null> {
  const res = await fetch(`/api/conversations/${id}`);
  if (!res.ok) return null;
  return res.json();
}

export async function renameConversation(id: string, title: string): Promise<void> {
  await fetch(`/api/conversations/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
}

export async function pinConversation(id: string, pinned: boolean): Promise<void> {
  await fetch(`/api/conversations/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pinned }),
  });
}

export async function deleteConversation(id: string): Promise<void> {
  await fetch(`/api/conversations/${id}`, { method: "DELETE" });
}

export async function saveMessage(
  conversationId: string,
  role: "user" | "assistant",
  content: string
): Promise<void> {
  await fetch(`/api/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role, content }),
  });
}

export async function saveArtifact(
  conversationId: string,
  artifact: { artifactGroupId: string; type: string; title: string; content: string; language?: string }
): Promise<void> {
  await fetch(`/api/conversations/${conversationId}/artifacts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(artifact),
  });
}

export function exportConversationUrl(id: string, format: "json" | "markdown") {
  return `/api/conversations/${id}/export?format=${format}`;
}

export const exportAllUrl = "/api/export";
