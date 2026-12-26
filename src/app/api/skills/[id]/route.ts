import { db, schema } from "@/lib/db";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const updates: Partial<typeof schema.skills.$inferInsert> = {};
  if (typeof body.name === "string") updates.name = body.name;
  if (typeof body.description === "string") updates.description = body.description;
  if (typeof body.config === "string") updates.config = body.config;
  if (typeof body.enabled === "boolean") updates.enabled = body.enabled;
  if (typeof body.createdAt === "number") updates.createdAt = body.createdAt;

  await db.update(schema.skills).set(updates).where(eq(schema.skills.id, id));
  return Response.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await db.delete(schema.skills).where(eq(schema.skills.id, id));
  return Response.json({ ok: true });
}
