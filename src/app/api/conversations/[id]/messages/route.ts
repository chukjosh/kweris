import { db, schema } from "@/lib/db";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role, content } = await req.json();

  if (!role || content === undefined) {
    return Response.json({ error: "role and content are required" }, { status: 400 });
  }

  const now = Date.now();
  const row = {
    id: crypto.randomUUID(),
    conversationId: id,
    role,
    content,
    createdAt: now,
  };

  await db.insert(schema.messages).values(row);
  await db.update(schema.conversations).set({ updatedAt: now }).where(eq(schema.conversations.id, id));

  return Response.json(row);
}
