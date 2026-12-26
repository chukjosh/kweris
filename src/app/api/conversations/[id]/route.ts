import { db, schema } from "@/lib/db";
import { asc, eq } from "drizzle-orm";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [conversation] = await db
    .select()
    .from(schema.conversations)
    .where(eq(schema.conversations.id, id));

  if (!conversation) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const [msgs, arts] = await Promise.all([
    db.select().from(schema.messages).where(eq(schema.messages.conversationId, id)).orderBy(asc(schema.messages.createdAt)),
    db.select().from(schema.artifacts).where(eq(schema.artifacts.conversationId, id)).orderBy(asc(schema.artifacts.createdAt)),
  ]);

  let forkedFrom: { id: string; title: string | null } | null = null;
  if (conversation.forkedFromId) {
    const [parent] = await db
      .select({ id: schema.conversations.id, title: schema.conversations.title })
      .from(schema.conversations)
      .where(eq(schema.conversations.id, conversation.forkedFromId));
    forkedFrom = parent ? { id: parent.id, title: parent.title } : { id: conversation.forkedFromId, title: null };
  }

  return Response.json({ conversation, messages: msgs, artifacts: arts, forkedFrom });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const updates: Partial<typeof schema.conversations.$inferInsert> = { updatedAt: Date.now() };
  if (typeof body.title === "string") updates.title = body.title;
  if (typeof body.pinned === "boolean") updates.pinned = body.pinned;
  await db
    .update(schema.conversations)
    .set(updates)
    .where(eq(schema.conversations.id, id));
  return Response.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await db.delete(schema.conversations).where(eq(schema.conversations.id, id));
  return Response.json({ ok: true });
}
