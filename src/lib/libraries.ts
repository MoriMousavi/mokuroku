import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { brand } from "@/lib/brand";
import { db } from "@/lib/db";
import { libraries, type Library } from "@/lib/db/schema";

/** Ensure the owner has a default library; create «کتابخانه من» if missing. */
export async function ensureDefaultLibrary(ownerUserID: string): Promise<Library> {
  const existingDefault = await db
    .select()
    .from(libraries)
    .where(
      and(
        eq(libraries.OwnerUserID, ownerUserID),
        eq(libraries.IsDefault, true),
        eq(libraries.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  if (existingDefault) return existingDefault;

  const anyActive = await db
    .select()
    .from(libraries)
    .where(
      and(eq(libraries.OwnerUserID, ownerUserID), eq(libraries.IsActive, true)),
    )
    .limit(1)
    .then((rows) => rows[0]);

  if (anyActive) {
    const now = new Date().toISOString();
    await db
      .update(libraries)
      .set({
        IsDefault: true,
        ModifiedBy: ownerUserID,
        ModifiedDateTime: now,
      })
      .where(eq(libraries.LibraryID, anyActive.LibraryID));
    return { ...anyActive, IsDefault: true };
  }

  const now = new Date().toISOString();
  const row: Library = {
    LibraryID: randomUUID(),
    OwnerUserID: ownerUserID,
    Name: brand.DEFAULT_LIBRARY_NAME,
    AccessLevel: "private",
    IsDefault: true,
    IsActive: true,
    CreatedBy: ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: ownerUserID,
    ModifiedDateTime: now,
  };

  await db.insert(libraries).values(row);
  return row;
}

export async function listOwnerLibraries(ownerUserID: string): Promise<Library[]> {
  return db
    .select()
    .from(libraries)
    .where(
      and(eq(libraries.OwnerUserID, ownerUserID), eq(libraries.IsActive, true)),
    );
}
