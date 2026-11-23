import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { brand } from "@/lib/brand";
import { db } from "@/lib/db";
import {
  libraries,
  shelves,
  type Library,
  type LibraryAccessLevel,
  type Shelf,
} from "@/lib/db/schema";
import { moderateLibraryName } from "@/lib/moderation";

const DEFAULT_SHELF_NAME = "قفسه اصلی";

async function createDefaultShelf(
  libraryID: string,
  actorUserID: string,
): Promise<Shelf> {
  const now = new Date().toISOString();
  const row: Shelf = {
    ShelfID: randomUUID(),
    LibraryID: libraryID,
    Name: DEFAULT_SHELF_NAME,
    AccessLevel: "inherit_library",
    SortOrder: 0,
    IsDefault: true,
    IsActive: true,
    CreatedBy: actorUserID,
    CreatedDateTime: now,
    ModifiedBy: actorUserID,
    ModifiedDateTime: now,
  };
  await db.insert(shelves).values(row);
  return row;
}

async function ensureDefaultShelf(
  libraryID: string,
  actorUserID: string,
): Promise<Shelf> {
  const existing = await db
    .select()
    .from(shelves)
    .where(
      and(
        eq(shelves.LibraryID, libraryID),
        eq(shelves.IsDefault, true),
        eq(shelves.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  if (existing) return existing;

  const anyShelf = await db
    .select()
    .from(shelves)
    .where(and(eq(shelves.LibraryID, libraryID), eq(shelves.IsActive, true)))
    .limit(1)
    .then((rows) => rows[0]);

  if (anyShelf) {
    const now = new Date().toISOString();
    await db
      .update(shelves)
      .set({
        IsDefault: true,
        ModifiedBy: actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(shelves.ShelfID, anyShelf.ShelfID));
    return { ...anyShelf, IsDefault: true };
  }

  return createDefaultShelf(libraryID, actorUserID);
}

/** Ensure the owner has a default library + default shelf. */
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

  if (existingDefault) {
    await ensureDefaultShelf(existingDefault.LibraryID, ownerUserID);
    return existingDefault;
  }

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
    await ensureDefaultShelf(anyActive.LibraryID, ownerUserID);
    return { ...anyActive, IsDefault: true };
  }

  const created = await createLibrary({
    ownerUserID,
    name: brand.DEFAULT_LIBRARY_NAME,
    accessLevel: "private",
    isDefault: true,
  });
  return created.library;
}

export async function listOwnerLibraries(ownerUserID: string): Promise<Library[]> {
  return db
    .select()
    .from(libraries)
    .where(
      and(eq(libraries.OwnerUserID, ownerUserID), eq(libraries.IsActive, true)),
    )
    .orderBy(asc(libraries.CreatedDateTime));
}

export async function getOwnedLibrary(
  ownerUserID: string,
  libraryID: string,
): Promise<Library | null> {
  const row = await db
    .select()
    .from(libraries)
    .where(
      and(
        eq(libraries.LibraryID, libraryID),
        eq(libraries.OwnerUserID, ownerUserID),
        eq(libraries.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return row ?? null;
}

export async function listLibraryShelves(libraryID: string): Promise<Shelf[]> {
  return db
    .select()
    .from(shelves)
    .where(and(eq(shelves.LibraryID, libraryID), eq(shelves.IsActive, true)))
    .orderBy(asc(shelves.SortOrder), asc(shelves.CreatedDateTime));
}

export async function createLibrary(params: {
  ownerUserID: string;
  name: string;
  accessLevel: LibraryAccessLevel;
  isDefault?: boolean;
}): Promise<{ library: Library; shelf: Shelf }> {
  const name = params.name.trim();
  if (!name) {
    throw new Error("name_required");
  }

  const moderation = moderateLibraryName(name);
  if (moderation.status === "rejected") {
    throw new Error("name_rejected");
  }

  const now = new Date().toISOString();
  const libraryID = randomUUID();
  const library: Library = {
    LibraryID: libraryID,
    OwnerUserID: params.ownerUserID,
    Name: name,
    NameModerationStatus: moderation.status,
    AccessLevel: params.accessLevel,
    IsDefault: !!params.isDefault,
    IsActive: true,
    CreatedBy: params.ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };

  await db.insert(libraries).values(library);
  const shelf = await createDefaultShelf(libraryID, params.ownerUserID);
  return { library, shelf };
}

export function accessLevelLabelFa(level: string): string {
  switch (level) {
    case "public":
      return "عمومی";
    case "restricted":
      return "محدود";
    default:
      return "خصوصی";
  }
}
