import { createHash, createHmac, randomUUID } from "node:crypto";
import path from "node:path";
import { compare, getRounds, hash } from "bcryptjs";
import { BOOK_TYPE_SEEDS, LEGACY_WORK_KIND_TO_CODE } from "../book-types-seed";
import { is } from "drizzle-orm";
import {
  drizzle as drizzleNodePg,
  type NodePgDatabase,
} from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { getTableConfig, PgTable, type PgColumn } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { resolveDatabaseUrl } from "@/lib/db-url";
import * as schema from "./schema";

/**
 * Production: PostgreSQL via MOKUROKU_DATABASE_URL (owner Neon/etc.)
 * or DATABASE_URL. Local fallback: embedded Postgres (PGlite) in ./data/pglite.
 * Tables, columns and indexes are created idempotently on first use.
 */

type Database = NodePgDatabase<typeof schema>;

type Bootstrap = {
  exec(sql: string): Promise<void>;
  query(sql: string, params?: unknown[]): Promise<Array<Record<string, unknown>>>;
  withLock<T>(fn: () => Promise<T>): Promise<T>;
};

const SCHEMA_TABLES = (Object.values(schema) as unknown[]).filter(
  (value): value is PgTable => is(value, PgTable),
);

const INDEX_STATEMENTS = [
  `CREATE INDEX IF NOT EXISTS idx_books_library ON "Books"("LibraryID")`,
  `CREATE INDEX IF NOT EXISTS idx_books_library_active ON "Books"("LibraryID", "IsActive")`,
  `CREATE INDEX IF NOT EXISTS idx_books_shelf ON "Books"("ShelfID") WHERE "ShelfID" IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_books_title ON "Books"("Title")`,
  `CREATE INDEX IF NOT EXISTS idx_books_author ON "Books"("Author")`,
  `CREATE INDEX IF NOT EXISTS idx_books_book_type ON "Books"("BookTypeID")`,
  `CREATE INDEX IF NOT EXISTS idx_books_work_kind ON "Books"("WorkKind")`,
  `CREATE INDEX IF NOT EXISTS idx_books_queue ON "Books"("LibraryID", "QueuePriority")`,
  `CREATE INDEX IF NOT EXISTS idx_books_purchase_queue ON "Books"("LibraryID", "PurchaseQueuePriority")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_booktypes_code ON "BookTypes"("BookTypeCode")`,
  `CREATE INDEX IF NOT EXISTS idx_booktypes_active ON "BookTypes"("IsActive", "IsOther", "SortOrder")`,
  `CREATE INDEX IF NOT EXISTS idx_shelves_scheme_active ON "Shelves"("ShelfSchemeID", "IsActive")`,
  `CREATE INDEX IF NOT EXISTS idx_readingrecords_book ON "ReadingRecords"("BookID")`,
  `CREATE INDEX IF NOT EXISTS idx_readingrecords_active ON "ReadingRecords"("BookID", "IsActive")`,
  `CREATE INDEX IF NOT EXISTS idx_bookcontententries_book ON "BookContentEntries"("BookID", "SortOrder")`,
  `CREATE INDEX IF NOT EXISTS idx_bookcontententries_parent ON "BookContentEntries"("BookID", "ParentEntryID", "SortOrder")`,
  `CREATE INDEX IF NOT EXISTS idx_booknotes_book ON "BookNotes"("BookID", "SortOrder")`,
  `CREATE INDEX IF NOT EXISTS idx_bookquotes_book ON "BookQuotes"("BookID", "SortOrder")`,
  `CREATE INDEX IF NOT EXISTS idx_bookcharacters_book ON "BookCharacters"("BookID", "SortOrder")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_bookstudylinks_pair ON "BookStudyLinks"("SourceKind", "SourceID", "TargetKind", "TargetID")`,
  `CREATE INDEX IF NOT EXISTS idx_bookstudylinks_book ON "BookStudyLinks"("BookID")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_bookplacements_book_shelf ON "BookPlacements"("BookID", "ShelfID") WHERE "ShelfID" IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_bookplacements_book_library ON "BookPlacements"("BookID", "LibraryID")`,
  `CREATE INDEX IF NOT EXISTS idx_bookplacements_library_shelf ON "BookPlacements"("LibraryID", "ShelfID")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON "Users"(lower("Email"))`,
  `CREATE INDEX IF NOT EXISTS idx_people_owner ON "People"("OwnerUserID")`,
  `CREATE INDEX IF NOT EXISTS idx_people_name ON "People"("Name")`,
  `CREATE INDEX IF NOT EXISTS idx_publishers_owner ON "Publishers"("OwnerUserID")`,
  `CREATE INDEX IF NOT EXISTS idx_bookstores_owner ON "Bookstores"("OwnerUserID")`,
  `CREATE INDEX IF NOT EXISTS idx_bookstores_name ON "Bookstores"("Name")`,
  `CREATE INDEX IF NOT EXISTS idx_entityuserdata_user_kind ON "EntityUserData"("UserID", "EntityKind")`,
  `CREATE INDEX IF NOT EXISTS idx_entityuserdata_entity ON "EntityUserData"("EntityKind", "EntityID")`,
  `CREATE INDEX IF NOT EXISTS idx_publishers_name ON "Publishers"("Name")`,
  `CREATE INDEX IF NOT EXISTS idx_bookpeople_book ON "BookPeople"("BookID")`,
  `CREATE INDEX IF NOT EXISTS idx_bookpeople_person ON "BookPeople"("PersonID")`,
  `CREATE INDEX IF NOT EXISTS idx_genregroups_active ON "GenreGroups"("IsActive", "SortOrder")`,
  `CREATE INDEX IF NOT EXISTS idx_genres_group ON "Genres"("GenreGroupID", "SortOrder")`,
  `CREATE INDEX IF NOT EXISTS idx_genres_active ON "Genres"("IsActive", "SortOrder")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_bookgenres_book_genre ON "BookGenres"("BookID", "GenreID")`,
  `CREATE INDEX IF NOT EXISTS idx_bookgenres_genre ON "BookGenres"("GenreID")`,
  `CREATE INDEX IF NOT EXISTS idx_keywords_owner ON "Keywords"("OwnerUserID")`,
  `CREATE INDEX IF NOT EXISTS idx_keywords_term ON "Keywords"("OwnerUserID", "Term")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_keywords_identity ON "Keywords"("OwnerUserID", "IdentityKey") WHERE "IsActive" = true`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_bookkeywords_pair ON "BookKeywords"("BookID", "KeywordID")`,
  `CREATE INDEX IF NOT EXISTS idx_bookkeywords_book ON "BookKeywords"("BookID")`,
  `CREATE INDEX IF NOT EXISTS idx_bookkeywords_keyword ON "BookKeywords"("KeywordID")`,
  `CREATE INDEX IF NOT EXISTS idx_booklists_library ON "BookLists"("LibraryID")`,
  `CREATE INDEX IF NOT EXISTS idx_booklistitems_list ON "BookListItems"("BookListID")`,
  `CREATE INDEX IF NOT EXISTS idx_lending_owner ON "LendingRequests"("OwnerUserID", "Status")`,
  `CREATE INDEX IF NOT EXISTS idx_lending_borrower ON "LendingRequests"("BorrowerUserID", "Status")`,
  `CREATE INDEX IF NOT EXISTS idx_lending_book ON "LendingRequests"("BookID")`,
  `CREATE INDEX IF NOT EXISTS idx_manual_loans_owner ON "ManualLoans"("OwnerUserID", "ReturnedAt")`,
  `CREATE INDEX IF NOT EXISTS idx_manual_loans_book ON "ManualLoans"("BookID")`,
  `CREATE INDEX IF NOT EXISTS idx_storedimages_owner ON "StoredImages"("OwnerUserID")`,
  `CREATE INDEX IF NOT EXISTS idx_categories_parent ON "Categories"("ParentCategoryID")`,
  `CREATE INDEX IF NOT EXISTS idx_categories_active ON "Categories"("IsActive")`,
  `CREATE INDEX IF NOT EXISTS idx_books_main_category ON "Books"("MainCategoryID")`,
  `CREATE INDEX IF NOT EXISTS idx_books_sub_category ON "Books"("SubCategoryID")`,
  `CREATE INDEX IF NOT EXISTS idx_booksubjects_book ON "BookSubjects"("BookID")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_booksubjects_primary ON "BookSubjects"("BookID") WHERE "IsPrimary" = true`,
  `CREATE INDEX IF NOT EXISTS idx_libraries_owner_active_default ON "Libraries"("OwnerUserID", "IsActive", "IsDefault")`,
  `CREATE INDEX IF NOT EXISTS idx_shelfschemes_library_active ON "ShelfSchemes"("LibraryID", "IsActive")`,
  `CREATE INDEX IF NOT EXISTS idx_books_cover_path ON "Books"("CoverPath") WHERE "CoverPath" IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_books_missing_book_type ON "Books"("WorkKind") WHERE "BookTypeID" = '' OR "BookTypeID" IS NULL`,
];

function sqlLiteral(value: unknown): string {
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
}

function columnDefinition(column: PgColumn, forAlter: boolean): string {
  const parts = [`"${column.name}"`, column.getSQLType()];
  const hasLiteralDefault =
    column.hasDefault &&
    column.default !== undefined &&
    (typeof column.default === "string" ||
      typeof column.default === "number" ||
      typeof column.default === "boolean");
  if (!forAlter && column.primary) parts.push("PRIMARY KEY");
  if (column.notNull && (!forAlter || hasLiteralDefault)) parts.push("NOT NULL");
  if (hasLiteralDefault) parts.push(`DEFAULT ${sqlLiteral(column.default)}`);
  if (!forAlter && column.isUnique) parts.push("UNIQUE");
  return parts.join(" ");
}

function buildSchemaStatements(): string[] {
  const statements: string[] = [];
  for (const table of SCHEMA_TABLES) {
    const config = getTableConfig(table);
    const defs = config.columns.map((c) => columnDefinition(c, false));
    statements.push(`CREATE TABLE IF NOT EXISTS "${config.name}" (${defs.join(", ")})`);
  }
  for (const table of SCHEMA_TABLES) {
    const config = getTableConfig(table);
    for (const column of config.columns) {
      if (column.primary) continue;
      statements.push(
        `ALTER TABLE "${config.name}" ADD COLUMN IF NOT EXISTS ${columnDefinition(column, true)}`,
      );
    }
  }
  statements.push(...INDEX_STATEMENTS);
  return statements;
}

type BootstrapUserRow = {
  UserID: string;
  CreatedBy: string;
  PasswordHash: string;
  IsActive: boolean;
  MustChangePassword: boolean;
  TempPasswordExpiresAt: string | null;
  Role: string;
};

type InitState = {
  Meta: Record<string, string> | null;
  BootstrapUser: BootstrapUserRow | null;
  NeedsSeed: boolean;
};

const BOOK_TYPE_SEED_VERSION = createHash("sha256")
  .update(JSON.stringify([1, BOOK_TYPE_SEEDS, LEGACY_WORK_KIND_TO_CODE]))
  .digest("hex");

function bootstrapConfig() {
  const email = process.env.BOOTSTRAP_USER_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_USER_PASSWORD;
  if (!email || !password || password.length < 8) return null;
  return { email, password };
}

function bootstrapFingerprint(
  email: string,
  password: string,
  userID: string,
  passwordHash: string,
): string | null {
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret)
    .update(JSON.stringify(["mokuroku-bootstrap-v1", email, password, userID, passwordHash]))
    .digest("hex");
}

async function saveMeta(boot: Bootstrap, key: string, value: string) {
  await boot.query(
    `INSERT INTO "AppMeta" ("Key", "Value") VALUES ($1, $2)
     ON CONFLICT ("Key") DO UPDATE SET "Value" = EXCLUDED."Value"`,
    [key, value],
  );
}

/** Read all initialization state in one round trip. */
async function readInitState(boot: Bootstrap): Promise<InitState> {
  const config = bootstrapConfig();
  const rows = await boot.query(
    `SELECT
       (SELECT json_object_agg("Key", "Value") FROM "AppMeta"
         WHERE "Key" IN ('schema_hash', 'bootstrap_user_fingerprint', 'book_type_seed_version')) AS "Meta",
       (SELECT row_to_json(u) FROM (
          SELECT "UserID", "CreatedBy", "PasswordHash", "IsActive",
                 "MustChangePassword", "TempPasswordExpiresAt", "Role"
          FROM "Users" WHERE lower("Email") = $1::text LIMIT 1
        ) u) AS "BootstrapUser",
       (
         EXISTS (
           SELECT 1
           FROM jsonb_to_recordset($2::jsonb) AS s(
             "BookTypeID" text, "BookTypeTitle" text, "BookTypeDescription" text,
             "BookTypeCode" text, "IsOther" boolean, "SortOrder" integer)
           LEFT JOIN "BookTypes" t ON t."BookTypeID" = s."BookTypeID"
           WHERE t."BookTypeID" IS NULL
              OR (t."CreatedBy" = 'seed' AND (
                t."BookTypeTitle" IS DISTINCT FROM s."BookTypeTitle"
                OR t."BookTypeDescription" IS DISTINCT FROM s."BookTypeDescription"
                OR t."BookTypeCode" IS DISTINCT FROM s."BookTypeCode"
                OR t."IsOther" IS DISTINCT FROM s."IsOther"
                OR t."SortOrder" IS DISTINCT FROM s."SortOrder"))
         )
         OR EXISTS (
           SELECT 1 FROM "Books" b
           WHERE (b."BookTypeID" = '' OR b."BookTypeID" IS NULL)
             AND EXISTS (
               SELECT 1 FROM "BookTypes" t
               WHERE t."BookTypeCode" = b."WorkKind"
                  OR t."BookTypeCode" = ($3::jsonb ->> b."WorkKind")
             )
         )
       ) AS "NeedsSeed"`,
    [
      config?.email ?? null,
      JSON.stringify(BOOK_TYPE_SEEDS),
      JSON.stringify(LEGACY_WORK_KIND_TO_CODE),
    ],
  );
  return rows[0] as unknown as InitState;
}

async function applySchema(boot: Bootstrap) {
  const statements = buildSchemaStatements();
  const version = createHash("sha256").update(statements.join(";")).digest("hex");

  await boot.withLock(async () => {
    let state: InitState | undefined;
    try {
      state = await readInitState(boot);
    } catch {
      state = undefined;
    }

    if (state?.Meta?.schema_hash !== version) {
      await boot.exec(statements.join(";\n"));
      await saveMeta(boot, "schema_hash", version);
      state = await readInitState(boot);
    }

    await ensureBootstrapUser(boot, state!);
    if (
      !state ||
      state.NeedsSeed ||
      state.Meta?.book_type_seed_version !== BOOK_TYPE_SEED_VERSION
    ) {
      await ensureBookTypeSeeds(boot);
      if (state?.Meta?.book_type_seed_version !== BOOK_TYPE_SEED_VERSION) {
        await saveMeta(boot, "book_type_seed_version", BOOK_TYPE_SEED_VERSION);
      }
    }
  });
}

/** Idempotent seed of the 9 Book Types + Other; backfills Books.BookTypeID from WorkKind. */
async function ensureBookTypeSeeds(boot: Bootstrap) {
  const now = new Date().toISOString();

  for (const seed of BOOK_TYPE_SEEDS) {
    await boot.query(
      `INSERT INTO "BookTypes"
        ("BookTypeID", "BookTypeTitle", "BookTypeDescription", "BookTypeCode",
         "IsOther", "IsActive", "SortOrder",
         "CreatedBy", "CreatedDateTime", "ModifiedBy", "ModifiedDateTime")
       VALUES ($1, $2, $3, $4, $5, true, $6, 'seed', $7, 'seed', $7)
       ON CONFLICT ("BookTypeID") DO UPDATE SET
         "BookTypeTitle" = EXCLUDED."BookTypeTitle",
         "BookTypeDescription" = EXCLUDED."BookTypeDescription",
         "BookTypeCode" = EXCLUDED."BookTypeCode",
         "IsOther" = EXCLUDED."IsOther",
         "SortOrder" = EXCLUDED."SortOrder",
         "ModifiedBy" = 'seed',
         "ModifiedDateTime" = EXCLUDED."ModifiedDateTime"
       WHERE "BookTypes"."CreatedBy" = 'seed'`,
      [
        seed.BookTypeID,
        seed.BookTypeTitle,
        seed.BookTypeDescription,
        seed.BookTypeCode,
        seed.IsOther,
        seed.SortOrder,
        now,
      ],
    );
  }

  // Map legacy WorkKind codes onto seeded BookTypeIDs without wiping custom admin rows.
  for (const [legacy, code] of Object.entries(LEGACY_WORK_KIND_TO_CODE)) {
    await boot.query(
      `UPDATE "Books" AS b
       SET "BookTypeID" = t."BookTypeID",
           "WorkKind" = t."BookTypeCode",
           "ModifiedBy" = CASE
             WHEN b."BookTypeID" = '' OR b."BookTypeID" IS NULL THEN 'seed'
             ELSE b."ModifiedBy"
           END,
           "ModifiedDateTime" = CASE
             WHEN b."BookTypeID" = '' OR b."BookTypeID" IS NULL THEN $3
             ELSE b."ModifiedDateTime"
           END
       FROM "BookTypes" AS t
       WHERE t."BookTypeCode" = $1
         AND b."WorkKind" = $2
         AND (b."BookTypeID" = '' OR b."BookTypeID" IS NULL)`,
      [code, legacy, now],
    );
  }

  // Books already on a seed code but missing BookTypeID.
  await boot.query(
    `UPDATE "Books" AS b
     SET "BookTypeID" = t."BookTypeID",
         "ModifiedBy" = 'seed',
         "ModifiedDateTime" = $1
     FROM "BookTypes" AS t
     WHERE t."BookTypeCode" = b."WorkKind"
       AND (b."BookTypeID" = '' OR b."BookTypeID" IS NULL)`,
    [now],
  );
}

// Admin promotion runs after DB handle exists (see getDb).

/**
 * Hosted bootstrap account from BOOTSTRAP_USER_* env.
 * Creates the user when missing; if CreatedBy=bootstrap, re-syncs the password
 * hash from env so secret updates take effect without manual DB edits.
 */
async function ensureBootstrapUser(boot: Bootstrap, state: InitState) {
  const email = process.env.BOOTSTRAP_USER_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_USER_PASSWORD;
  if (!email || !password) return;
  if (password.length < 8) {
    console.error(
      "[mokuroku] BOOTSTRAP_USER_PASSWORD must be at least 8 characters",
    );
    return;
  }

  const now = new Date().toISOString();
  const row = state.BootstrapUser;

  if (row) {
    if (row.CreatedBy !== "bootstrap") return;
    const stored = state.Meta?.bootstrap_user_fingerprint;
    const currentFingerprint = bootstrapFingerprint(
      email,
      password,
      row.UserID,
      row.PasswordHash,
    );
    let strongHash = false;
    try {
      strongHash = getRounds(row.PasswordHash) === 12;
    } catch {
      strongHash = false;
    }
    let passwordMatches =
      strongHash && !!currentFingerprint && stored === currentFingerprint;
    // First start after upgrading, or a rotated auth secret: verify the existing
    // hash once and retain it when it already represents the configured password.
    if (!passwordMatches && strongHash && currentFingerprint) {
      passwordMatches = await compare(password, row.PasswordHash);
    }

    if (passwordMatches) {
      if (
        row.IsActive === true &&
        row.MustChangePassword === false &&
        row.TempPasswordExpiresAt === null &&
        row.Role === "admin"
      ) {
        if (stored !== currentFingerprint && currentFingerprint) {
          await saveMeta(boot, "bootstrap_user_fingerprint", currentFingerprint);
        }
        return;
      }
    }

    const passwordHash = passwordMatches
      ? row.PasswordHash
      : await hash(password, 12);
    await boot.query(
      `UPDATE "Users" SET
         "PasswordHash" = $1,
         "IsActive" = true,
         "MustChangePassword" = false,
         "TempPasswordExpiresAt" = NULL,
         "Role" = 'admin',
         "ModifiedBy" = 'bootstrap',
         "ModifiedDateTime" = $2
       WHERE "UserID" = $3`,
      [passwordHash, now, row.UserID],
    );
    const fingerprint = bootstrapFingerprint(email, password, row.UserID, passwordHash);
    if (fingerprint && fingerprint !== stored) {
      await saveMeta(boot, "bootstrap_user_fingerprint", fingerprint);
    }
    return;
  }

  const passwordHash = await hash(password, 12);
  const newUserID = randomUUID();

  const displayName =
    process.env.BOOTSTRAP_USER_NAME?.trim() || email.split("@")[0] || "user";
  await boot.query(
    `INSERT INTO "Users"
      ("UserID", "Email", "PasswordHash", "DisplayName", "IsActive", "MustChangePassword",
       "Role", "CreatedBy", "CreatedDateTime", "ModifiedBy", "ModifiedDateTime")
     VALUES ($1, $2, $3, $4, true, false, 'admin', 'bootstrap', $5, 'bootstrap', $5)`,
    [newUserID, email, passwordHash, displayName, now],
  );
  const fingerprint = bootstrapFingerprint(email, password, newUserID, passwordHash);
  if (fingerprint) {
    await saveMeta(boot, "bootstrap_user_fingerprint", fingerprint);
  }
}

function createPostgresDatabase(connectionString: string): Database {
  const pool = new Pool({
    connectionString,
    max: 8,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
  });
  pool.on("error", (err) => console.error("postgres pool error", err));

  let ready: Promise<void> | null = null;
  const ensureReady = () => {
    ready ??= (async () => {
      const client = await pool.connect();
      try {
        await applySchema({
          exec: async (sql) => {
            await client.query(sql);
          },
          query: async (sql, params) => (await client.query(sql, params)).rows,
          withLock: async (fn) => {
            await client.query("SELECT pg_advisory_lock(727274)");
            try {
              return await fn();
            } finally {
              await client.query("SELECT pg_advisory_unlock(727274)");
            }
          },
        });
      } finally {
        client.release();
      }
    })().catch((err) => {
      ready = null;
      throw err;
    });
    return ready;
  };

  class LazyPool {
    query(...args: unknown[]) {
      return ensureReady().then(() =>
        (pool.query as (...a: unknown[]) => unknown)(...args),
      );
    }
    connect() {
      return ensureReady().then(() => pool.connect());
    }
  }

  return drizzleNodePg({
    client: new LazyPool() as unknown as Pool,
    schema,
  });
}

function createEmbeddedDatabase(): Database {
  type Pglite = import("@electric-sql/pglite").PGlite;
  let instance: Promise<Pglite> | null = null;

  const open = () => {
    instance ??= (async () => {
      if (
        process.env.MOKUROKU_REQUIRE_DATABASE === "true" ||
        process.env.VERCEL ||
        process.env.AWS_LAMBDA_FUNCTION_NAME
      ) {
        throw new Error(
          "database_not_configured: set MOKUROKU_DATABASE_URL; the embedded local database is not used on hosted runtimes",
        );
      }
      const { PGlite } = await import("@electric-sql/pglite");
      const dir = process.env.PGLITE_DIR?.trim()
        ? path.resolve(process.env.PGLITE_DIR.trim())
        : path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "pglite");
      const pg = new PGlite(dir);
      await pg.waitReady;
      await applySchema({
        exec: async (sql) => {
          await pg.exec(sql);
        },
        query: async (sql, params) =>
          (await pg.query(sql, params)).rows as Array<Record<string, unknown>>,
        withLock: (fn) => fn(),
      });
      return pg;
    })().catch((err) => {
      instance = null;
      throw err;
    });
    return instance;
  };

  const lazy = {
    query: (...args: unknown[]) =>
      open().then((pg) => (pg.query as (...a: unknown[]) => unknown)(...args)),
    exec: (sql: string) => open().then((pg) => pg.exec(sql)),
    transaction: (fn: Parameters<Pglite["transaction"]>[0]) =>
      open().then((pg) => pg.transaction(fn)),
  };

  return drizzlePglite({
    client: lazy as unknown as Pglite,
    schema,
  }) as unknown as Database;
}

const globalForDb = globalThis as unknown as { __mokurokuDb?: Database };

const databaseUrl = resolveDatabaseUrl();

export const dbDriver: "postgres" | "embedded" = databaseUrl ? "postgres" : "embedded";

export const db: Database = (globalForDb.__mokurokuDb ??= databaseUrl
  ? createPostgresDatabase(databaseUrl)
  : createEmbeddedDatabase());
