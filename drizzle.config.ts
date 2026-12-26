import type { Config } from "drizzle-kit";

export default {
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "sqlite",
  dbCredentials: {
    url: process.env.KWERIS_DB_PATH || "./data/kweris.db",
  },
} satisfies Config;
