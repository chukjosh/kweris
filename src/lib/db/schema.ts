import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

/**
 * A single chat thread. One conversation can hold many messages and many
 * artifact versions (artifacts reference conversationId, not the reverse).
 */
export const conversations = sqliteTable("conversations", {
  id: text("id").primaryKey(),
  title: text("title").notNull().default("New conversation"),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  forkedFromId: text("forked_from_id"),
  pinned: integer("pinned", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const messages = sqliteTable(
  "messages",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    content: text("content").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_messages_conversation").on(table.conversationId)]
);

/**
 * Every artifact version is its own row, linked by artifactGroupId so the
 * existing back/forward version history in the UI maps directly onto rows
 * ordered by createdAt. artifactGroupId is the stable id the model reuses
 * across regenerations; id is unique per version.
 */
export const artifacts = sqliteTable(
  "artifacts",
  {
    id: text("id").primaryKey(),
    artifactGroupId: text("artifact_group_id").notNull(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    content: text("content").notNull(),
    /** Only meaningful for type "code" - e.g. "python", "typescript". */
    language: text("language"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_artifacts_conversation").on(table.conversationId)]
);

/**
 * Non-sensitive, server-persisted settings only. API keys are deliberately
 * NEVER stored here - they stay client-side in localStorage, forwarded
 * per-request to /api/chat. This table holds things like default
 * provider/model, theme, and feature toggles that are fine to persist
 * server-side because they carry no credential material.
 */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

/**
 * Registry for user-defined skills/tools (roadmap feature - schema exists
 * now so the settings UI and agent runner have somewhere to read from as
 * this fills in).
 */
export const skills = sqliteTable("skills", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  /** JSON-encoded config: prompt fragment, tool bindings, etc. */
  config: text("config").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at").notNull(),
});
