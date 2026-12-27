import { sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import { appMeta } from "@/lib/db/schema";

async function readState(key: string, fingerprint: SQL) {
  const result = await db.execute(sql`
    SELECT (${fingerprint}) AS current,
           (SELECT "Value" FROM "AppMeta" WHERE "Key" = ${key}) AS saved
  `);
  const row = result.rows[0] as { current: string; saved: string | null };
  return row;
}

async function saveState(key: string, value: string) {
  await db
    .insert(appMeta)
    .values({ Key: key, Value: value })
    .onConflictDoUpdate({ target: appMeta.Key, set: { Value: value } });
}

/**
 * Run synchronization only when the underlying data differs from the last
 * successful run. The fingerprint is persistent across server processes.
 */
export async function syncWhenChanged(
  key: string,
  fingerprint: SQL,
  sync: () => Promise<void>,
): Promise<void> {
  const before = await readState(key, fingerprint);
  if (before.current === before.saved) return;

  await sync();
  let previous = before.current;
  let current = (await readState(key, fingerprint)).current;

  // The sync itself may have changed the data. Verify with one more idempotent
  // pass so a concurrent edit during synchronization is not marked as complete.
  if (current !== previous) {
    previous = current;
    await sync();
    current = (await readState(key, fingerprint)).current;
  }

  if (current === previous) {
    await saveState(key, current);
  }
}
