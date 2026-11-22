import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

/**
 * Local SQLite for slice 1 — no Neon/Postgres required yet.
 * Default file: F:\Soroush\app\data\soroush.dev.sqlite
 *
 * To switch to Postgres/Neon later:
 * 1. Set DATABASE_URL to a dedicated Neon connection string (never other DBs).
 * 2. Change drizzle driver to `drizzle-orm/neon-http` or `node-postgres`.
 * 3. Update drizzle.config.ts dialect to `postgresql`.
 * See README.md § "Switching to Postgres / Neon".
 */
function resolveSqlitePath() {
  const fromEnv = process.env.SQLITE_PATH;
  if (fromEnv && fromEnv.trim().length > 0) {
    return path.isAbsolute(fromEnv)
      ? fromEnv
      : path.join(process.cwd(), fromEnv);
  }
  return path.join(process.cwd(), "data", "soroush.dev.sqlite");
}

const sqlitePath = resolveSqlitePath();
fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });

const sqlite = new Database(sqlitePath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });
export { sqlitePath };
