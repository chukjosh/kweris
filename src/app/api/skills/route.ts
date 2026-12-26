import { db, schema } from "@/lib/db";
import { desc } from "drizzle-orm";

export const runtime = "nodejs";

export async function GET() {
  const rows = await db.select().from(schema.skills).orderBy(desc(schema.skills.createdAt));
  return Response.json(rows);
}

export async function POST(req: Request) {
  const { name, description, config } = await req.json();
  if (!name || !description) {
    return Response.json({ error: "name and description are required" }, { status: 400 });
  }
  const row = {
    id: crypto.randomUUID(),
    name,
    description,
    config: config ?? "",
    enabled: true,
    createdAt: Date.now(),
  };
  await db.insert(schema.skills).values(row);
  return Response.json(row);
}
