import { db, schema } from "@/lib/db";

export const runtime = "nodejs";

// "Download all my data" - the whole point of a plain SQLite file behind
// this app is that nothing is locked in. This just gives people a
// ready-made bundle instead of making them go find the .db file themselves.
export async function GET(req: Request) {
  const format = new URL(req.url).searchParams.get("format") || "json";
  const [conversations, messages, artifacts, settings] = await Promise.all([
    db.select().from(schema.conversations),
    db.select().from(schema.messages),
    db.select().from(schema.artifacts),
    db.select().from(schema.settings),
  ]);

  if (format === "markdown") {
    const lines: string[] = [`# Kweris Data Export`, `Exported: ${new Date().toISOString()}`, ""];
    for (const c of conversations) {
      lines.push(`## ${c.title} (${c.provider} / ${c.model})`, "");
      const convMsgs = messages.filter((m) => m.conversationId === c.id);
      for (const m of convMsgs) {
        lines.push(`### ${m.role === "user" ? "User" : "Assistant"}`, "", m.content, "");
      }
      lines.push("---", "");
    }
    return new Response(lines.join("\n"), {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="kweris-export-${Date.now()}.md"`,
      },
    });
  }

  const payload = {
    exportedAt: new Date().toISOString(),
    version: 1,
    conversations,
    messages,
    artifacts,
    settings,
  };

  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="kweris-export-${Date.now()}.json"`,
    },
  });
}
