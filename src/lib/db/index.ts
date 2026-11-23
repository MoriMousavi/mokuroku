import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

/**
 * Local SQLite for slice development — no Neon/Postgres required yet.
 * Default file: F:\Soroush\app\data\soroush.dev.sqlite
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

/** Lightweight local bootstrap so slice DBs stay runnable without a manual migrate step. */
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS Users (
    UserID TEXT PRIMARY KEY NOT NULL,
    Email TEXT NOT NULL UNIQUE,
    PasswordHash TEXT NOT NULL,
    DisplayName TEXT NOT NULL,
    IsActive INTEGER NOT NULL DEFAULT 1,
    MustChangePassword INTEGER NOT NULL DEFAULT 1,
    TempPasswordExpiresAt TEXT,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS Libraries (
    LibraryID TEXT PRIMARY KEY NOT NULL,
    OwnerUserID TEXT NOT NULL,
    Name TEXT NOT NULL,
    NameModerationStatus TEXT NOT NULL DEFAULT 'ok',
    AccessLevel TEXT NOT NULL DEFAULT 'private',
    IsDefault INTEGER NOT NULL DEFAULT 0,
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS Shelves (
    ShelfID TEXT PRIMARY KEY NOT NULL,
    LibraryID TEXT NOT NULL,
    Name TEXT NOT NULL,
    AccessLevel TEXT NOT NULL DEFAULT 'inherit_library',
    SortOrder INTEGER NOT NULL DEFAULT 0,
    IsDefault INTEGER NOT NULL DEFAULT 0,
    IsActive INTEGER NOT NULL DEFAULT 1,
    CreatedBy TEXT NOT NULL,
    CreatedDateTime TEXT NOT NULL,
    ModifiedBy TEXT NOT NULL,
    ModifiedDateTime TEXT NOT NULL
  );
`);

try {
  sqlite.exec(
    `ALTER TABLE Libraries ADD COLUMN NameModerationStatus TEXT NOT NULL DEFAULT 'ok'`,
  );
} catch {
  /* column exists */
}

export const db = drizzle(sqlite, { schema });
export { sqlitePath };
