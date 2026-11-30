/**
 * Database URL resolution for Mokuroku.
 *
 * Prefer `MOKUROKU_DATABASE_URL` (owner-controlled Neon/Supabase/etc.).
 * Fall back to `DATABASE_URL` (legacy Cursor-injected Postgres, or local override).
 * Empty → embedded PGlite for local/dev.
 *
 * Note: Cursor secret binding reserves DATABASE_URL / NEON_* / POSTGRES_* / PG*,
 * so the owner-owned connection must use MOKUROKU_DATABASE_URL.
 */
export function resolveDatabaseUrl(): string {
  return (
    process.env.MOKUROKU_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    ""
  );
}

/** True when talking to a real Postgres (hosted or remote), not embedded PGlite. */
export function isHostedDatabase(): boolean {
  return Boolean(resolveDatabaseUrl());
}

/** Serverless / hosted process, even if the database URL is missing. */
export function isHostedRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.MOKUROKU_REQUIRE_DATABASE === "true",
  );
}

/** Self-service account flows exist only for a local developer machine. */
export function isLocalDevelopment(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    !isHostedDatabase() &&
    !isHostedRuntime()
  );
}
