import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { placeUsageStats } from "@/lib/db/schema";

export async function bumpPlaceUsage(
  placeKind: "country" | "city",
  placeKey: string,
): Promise<void> {
  const key = placeKey.trim();
  if (!key) return;
  const now = new Date().toISOString();
  const existing = await db
    .select()
    .from(placeUsageStats)
    .where(
      and(
        eq(placeUsageStats.PlaceKind, placeKind),
        eq(placeUsageStats.PlaceKey, key),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (existing) {
    await db
      .update(placeUsageStats)
      .set({
        UseCount: Number(existing.UseCount ?? 0) + 1,
        ModifiedDateTime: now,
      })
      .where(eq(placeUsageStats.PlaceUsageID, existing.PlaceUsageID));
    return;
  }
  await db.insert(placeUsageStats).values({
    PlaceUsageID: randomUUID(),
    PlaceKind: placeKind,
    PlaceKey: key,
    UseCount: 1,
    ModifiedDateTime: now,
  });
}

export async function getPlaceUsageMap(
  placeKind: "country" | "city",
): Promise<Record<string, number>> {
  const rows = await db
    .select()
    .from(placeUsageStats)
    .where(eq(placeUsageStats.PlaceKind, placeKind));
  const out: Record<string, number> = {};
  for (const row of rows) out[row.PlaceKey] = Number(row.UseCount ?? 0);
  return out;
}
