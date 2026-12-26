import { db, schema } from "@/lib/db";

export const runtime = "nodejs";

// Deliberately narrow: only these keys can be persisted server-side. API
// keys are never accepted here - they stay in the browser's localStorage
// and are forwarded per-request to /api/chat. Keeping an explicit allowlist
// (rather than trusting the request body) means a future refactor can't
// accidentally let a key slip into the database.
const ALLOWED_KEYS = new Set(["theme", "defaultProvider", "defaultModel"]);

export async function GET() {
  const rows = await db.select().from(schema.settings);
  const map: Record<string, string> = {};
  for (const row of rows) map[row.key] = row.value;
  return Response.json(map);
}

export async function PUT(req: Request) {
  const body = (await req.json()) as Record<string, string>;
  const now = Date.now();

  const rejected = Object.keys(body).filter((k) => !ALLOWED_KEYS.has(k));
  if (rejected.length > 0) {
    return Response.json(
      { error: `These keys can't be stored server-side: ${rejected.join(", ")}` },
      { status: 400 }
    );
  }

  for (const [key, value] of Object.entries(body)) {
    await db
      .insert(schema.settings)
      .values({ key, value, updatedAt: now })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: now } });
  }

  return Response.json({ ok: true });
}
