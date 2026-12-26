import { db, schema } from "@/lib/db";
import { desc } from "drizzle-orm";

export const runtime = "nodejs";

export async function GET() {
  const rows = await db
    .select()
    .from(schema.conversations)
    .orderBy(desc(schema.conversations.pinned), desc(schema.conversations.updatedAt));
  return Response.json(rows);
}

export async function POST(req: Request) {
  const { title, provider, model, forkedFromId } = await req.json();
  const now = Date.now();
  const row = {
    id: crypto.randomUUID(),
    title: title || "New conversation",
    provider,
    model,
    forkedFromId: forkedFromId ?? null,
    createdAt: now,
    updatedAt: now,
  };
  await db.insert(schema.conversations).values(row);
  return Response.json(row);
}
