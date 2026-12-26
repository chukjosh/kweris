import { db, schema } from "@/lib/db";
import { asc, eq } from "drizzle-orm";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const format = new URL(req.url).searchParams.get("format") || "json";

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

  if (format === "markdown") {
    const md = renderMarkdown(conversation, msgs, arts);
    return new Response(md, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slugify(conversation.title)}.md"`,
      },
    });
  }

  const payload = { conversation, messages: msgs, artifacts: arts };
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${slugify(conversation.title)}.json"`,
    },
  });
}

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "conversation";
}

function renderMarkdown(
  conversation: typeof schema.conversations.$inferSelect,
  msgs: (typeof schema.messages.$inferSelect)[],
  arts: (typeof schema.artifacts.$inferSelect)[]
) {
  const lines: string[] = [];
  lines.push(`# ${conversation.title}`);
  lines.push("");
  lines.push(`_${conversation.provider} / ${conversation.model} - exported ${new Date().toISOString()}_`);
  lines.push("");

  for (const m of msgs) {
    lines.push(`### ${m.role === "user" ? "You" : "Assistant"}`);
    lines.push("");
    lines.push(m.content);
    lines.push("");
  }

  if (arts.length > 0) {
    lines.push("---");
    lines.push("");
    lines.push("## Artifacts");
    lines.push("");
    for (const a of arts) {
      lines.push(`### ${a.title} (${a.type})`);
      lines.push("");
      lines.push("```" + (a.type === "html" || a.type === "react" ? "html" : a.type));
      lines.push(a.content);
      lines.push("```");
      lines.push("");
    }
  }

  return lines.join("\n");
}
