import { db, schema } from "@/lib/db";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { artifactGroupId, type, title, content, language } = await req.json();

  if (!artifactGroupId || !type || !content) {
    return Response.json({ error: "artifactGroupId, type, and content are required" }, { status: 400 });
  }

  const now = Date.now();
  const row = {
    id: crypto.randomUUID(),
    artifactGroupId,
    conversationId: id,
    type,
    title: title || "Untitled",
    content,
    language: language || null,
    createdAt: now,
  };

  await db.insert(schema.artifacts).values(row);
  await db.update(schema.conversations).set({ updatedAt: now }).where(eq(schema.conversations.id, id));

  return Response.json(row);
}
