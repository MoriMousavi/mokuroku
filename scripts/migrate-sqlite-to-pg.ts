/**
 * One-off import: copies the legacy local SQLite file (and data/covers images)
 * into the active database (DATABASE_URL, or the embedded PGlite when unset).
 * Idempotent: existing primary keys are left untouched.
 *
 *   pnpm db:import-sqlite            # SQLITE_PATH or ./data/mokuroku.dev.sqlite
 */
import fs from "node:fs";
import path from "node:path";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { db, dbDriver } from "../src/lib/db";
import * as schema from "../src/lib/db/schema";

const BATCH = 150;

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

async function main() {
  const sqlitePath = process.env.SQLITE_PATH?.trim()
    ? path.resolve(process.env.SQLITE_PATH.trim())
    : path.join(process.cwd(), "data", "mokuroku.dev.sqlite");
  if (!fs.existsSync(sqlitePath)) {
    console.error(`SQLite file not found: ${sqlitePath}`);
    process.exit(1);
  }

  const { default: Database } = await import("better-sqlite3");
  const source = new Database(sqlitePath, { readonly: true });
  const existingTables = new Set(
    (
      source
        .prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`)
        .all() as Array<{ name: string }>
    ).map((r) => r.name),
  );

  console.log(`Target database: ${dbDriver}`);

  const tables = (Object.values(schema) as unknown[]).filter(
    (v): v is PgTable => is(v, PgTable),
  );

  for (const table of tables) {
    const config = getTableConfig(table);
    if (
      !existingTables.has(config.name) ||
      config.name === "StoredImages" ||
      config.name === "AppMeta"
    ) {
      continue;
    }

    const sourceColumns = new Set(
      (
        source.prepare(`PRAGMA table_info("${config.name}")`).all() as Array<{
          name: string;
        }>
      ).map((c) => c.name),
    );
    const columns = config.columns.filter((c) => sourceColumns.has(c.name));
    const rows = source
      .prepare(`SELECT * FROM "${config.name}"`)
      .all() as Array<Record<string, unknown>>;

    let copied = 0;
    for (let i = 0; i < rows.length; i += BATCH) {
      const chunk = rows.slice(i, i + BATCH).map((row) => {
        const out: Record<string, unknown> = {};
        for (const column of columns) {
          let value = row[column.name];
          if (value === undefined || value === null) {
            out[column.name] = null;
            continue;
          }
          if (column.dataType === "boolean") value = Boolean(value);
          else if (column.columnType === "PgInteger") value = Math.round(Number(value));
          else if (column.dataType === "string") value = String(value);
          out[column.name] = value;
        }
        return out;
      });
      if (chunk.length === 0) continue;
      await db.insert(table).values(chunk as never).onConflictDoNothing();
      copied += chunk.length;
    }
    console.log(`${config.name.padEnd(22)} ${copied}/${rows.length}`);
  }
  source.close();

  const coversDir = path.join(process.cwd(), "data", "covers");
  if (fs.existsSync(coversDir)) {
    const now = new Date().toISOString();
    let images = 0;
    for (const fileName of fs.readdirSync(coversDir)) {
      const mimeType = MIME_BY_EXT[fileName.split(".").pop()?.toLowerCase() ?? ""];
      if (!mimeType) continue;
      await db
        .insert(schema.storedImages)
        .values({
          FileName: fileName,
          MimeType: mimeType,
          Data: fs.readFileSync(path.join(coversDir, fileName)),
          CreatedBy: "import",
          CreatedDateTime: now,
          ModifiedBy: "import",
          ModifiedDateTime: now,
        })
        .onConflictDoNothing();
      images += 1;
    }
    console.log(`StoredImages           ${images}`);
  }

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
