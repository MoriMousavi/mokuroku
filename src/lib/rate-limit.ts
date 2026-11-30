import { sql } from "drizzle-orm";
import { db } from "./db";

type Result = { ok: true } | { ok: false; retryAfterSec: number };

/**
 * Fixed-window rate limit shared through the database so every server
 * instance sees the same counters. If the counter store is unreachable the
 * call is refused (fail closed) instead of falling back to per-process counts
 * that an attacker could spread across instances.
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
    if (!row) return { ok: false, retryAfterSec: 30 };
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
    console.error(
      "rate-limit store unavailable:",
      err instanceof Error ? err.name : "error",
    );
    return { ok: false, retryAfterSec: 30 };
  }
}
