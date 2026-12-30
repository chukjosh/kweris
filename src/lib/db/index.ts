import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import path from "path";
import fs from "fs";
import * as schema from "./schema";

// A plain file on disk, in a gitignored data/ folder. This is deliberately
// the whole story for persistence: back it up, copy it, open it with any
// SQLite browser - there's no hidden service in between.
//
// Uses Node's built-in `node:sqlite` (stable since Node 22.5, no native
// compilation step) rather than better-sqlite3, wired through Drizzle's
// sqlite-proxy driver. This is a deliberate choice for an open-source
// project: it means `npm install` never invokes node-gyp, so contributors
// don't need build tools (Python, a C++ toolchain, etc.) just to run the
// app. Trade-off: node:sqlite is still marked experimental by Node - pin a
// Node version that has it (22.5+) and expect the occasional warning on
// stderr, which is harmless.
const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = process.env.KWERIS_DB_PATH || path.join(DATA_DIR, "kweris.db");

let sqliteInstance: DatabaseSync | null = null;

function getSqlite(): DatabaseSync {
  if (sqliteInstance) return sqliteInstance;

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const instance = new DatabaseSync(DB_PATH);
  instance.exec("PRAGMA busy_timeout = 5000;");
  instance.exec("PRAGMA journal_mode = WAL;");
  instance.exec("PRAGMA foreign_keys = ON;");

  runMigrations(instance);
  try {
    instance.exec("ALTER TABLE conversations ADD COLUMN forked_from_id TEXT;");
  } catch {
    // Column already exists
  }
  try {
    instance.exec("ALTER TABLE conversations ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;");
  } catch {
    // Column already exists
  }

  sqliteInstance = instance;
  return instance;
}

export const db = drizzle(
  async (sqlText, params, method) => {
    const stmt = getSqlite().prepare(sqlText);

    if (method === "run") {
      stmt.run(...params);
      return { rows: [] };
    }

    if (method === "get") {
      const row = stmt.get(...params) as Record<string, unknown> | undefined;
      return { rows: row ? [Object.values(row)] : [] };
    }

    // "all" and "values"
    const rows = stmt.all(...params) as Record<string, unknown>[];
    return { rows: rows.map((row) => Object.values(row)) };
  },
  { schema }
);

// Real, generated Drizzle migrations (in ./drizzle, regenerate after
// schema.ts changes with `npx drizzle-kit generate`), applied with a small
// synchronous runner rather than Drizzle's own sqlite-proxy migrate()
// helper. That helper is async (it expects a driver like libsql that reads
// migration files itself), which forces top-level await - that breaks
// under some tooling (tsx's CJS transform, certain test runners) even
// though Next.js itself tolerates it fine. node:sqlite's exec() is
// synchronous, so a hand-rolled runner avoids the async requirement
// entirely while still being a real, tracked, incremental migration
// system: applied migrations are recorded in __drizzle_migrations, keyed
// by the same journal Drizzle Kit generates, so re-running this is a no-op
// once a migration has already been applied.
function runMigrations(sqlite: DatabaseSync) {
  const migrationsDir = path.join(process.cwd(), "drizzle");
  const journalPath = path.join(migrationsDir, "meta", "_journal.json");
  if (!fs.existsSync(journalPath)) return; // no migrations generated yet

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS __drizzle_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tag TEXT NOT NULL UNIQUE,
      applied_at INTEGER NOT NULL
    );
  `);

  const journal = JSON.parse(fs.readFileSync(journalPath, "utf-8")) as {
    entries: { tag: string }[];
  };

  const applied = new Set(
    (sqlite.prepare("SELECT tag FROM __drizzle_migrations").all() as { tag: string }[]).map(
      (r) => r.tag
    )
  );

  for (const entry of journal.entries) {
    if (applied.has(entry.tag)) continue;

    const sqlPath = path.join(migrationsDir, `${entry.tag}.sql`);
    const sql = fs.readFileSync(sqlPath, "utf-8");
    const statements = sql
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);

    sqlite.exec("BEGIN");
    try {
      for (const statement of statements) {
        sqlite.exec(statement);
      }
      sqlite.prepare("INSERT INTO __drizzle_migrations (tag, applied_at) VALUES (?, ?)").run(
        entry.tag,
        Date.now()
      );
      sqlite.exec("COMMIT");
    } catch (e) {
      sqlite.exec("ROLLBACK");
      throw new Error(`Migration ${entry.tag} failed: ${(e as Error).message}`);
    }
  }
}

export { schema };
