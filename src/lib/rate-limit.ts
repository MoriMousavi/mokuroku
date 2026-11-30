import { sql } from "drizzle-orm";
import { db } from "./db";

type Bucket = { count: number; resetAt: number };
type Result = { ok: true } | { ok: false; retryAfterSec: number };

const memory = new Map<string, Bucket>();

function takeFromMemory(key: string, limit: number, windowMs: number): Result {
  const now = Date.now();
  if (memory.size > 5000) {
    for (const [k, b] of memory) if (b.resetAt <= now) memory.delete(k);
  }
  const existing = memory.get(key);
  if (!existing || existing.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  if (existing.count >= limit) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { ok: true };
}

/**
 * Fixed-window rate limit shared through the database so every server
 * instance sees the same counters. Falls back to per-process memory only if
 * the database call fails.
 */
export async function takeToken(
  key: string,
  limit: number,
  windowMs: number,
): Promise<Result> {
  const now = Date.now();
  try {
    const result = await db.execute(sql`
      INSERT INTO "RateLimits" ("LimitKey", "Count", "ResetAt")
      VALUES (${key}, 1, ${now + windowMs})
      ON CONFLICT ("LimitKey") DO UPDATE SET
        "Count" = CASE WHEN "RateLimits"."ResetAt" <= ${now}
                       THEN 1 ELSE "RateLimits"."Count" + 1 END,
        "ResetAt" = CASE WHEN "RateLimits"."ResetAt" <= ${now}
                         THEN ${now + windowMs} ELSE "RateLimits"."ResetAt" END
      RETURNING "Count", "ResetAt"
    `);
    const rows = (
      Array.isArray(result)
        ? result
        : ((result as { rows?: unknown[] }).rows ?? [])
    ) as { Count: number | string; ResetAt: number | string }[];
    const row = rows[0];
    if (!row) return takeFromMemory(key, limit, windowMs);
    if (Math.random() < 0.02) {
      void db
        .execute(sql`DELETE FROM "RateLimits" WHERE "ResetAt" <= ${now}`)
        .catch(() => undefined);
    }
    const count = Number(row.Count);
    if (count > limit) {
      return {
        ok: false,
        retryAfterSec: Math.max(
          1,
          Math.ceil((Number(row.ResetAt) - now) / 1000),
        ),
      };
    }
    return { ok: true };
  } catch (err) {
    console.error("rate-limit db error", err);
    return takeFromMemory(key, limit, windowMs);
  }
}
