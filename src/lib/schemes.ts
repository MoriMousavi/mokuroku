import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  libraries,
  shelfSchemes,
  shelves,
  SHELF_SCHEME_KINDS,
  type Shelf,
  type ShelfScheme,
  type ShelfSchemeKind,
} from "@/lib/db/schema";
import { moderateLibraryName } from "@/lib/moderation";

const DEFAULT_SCHEME_NAME = "عمومی";
const DEFAULT_SHELF_NAME = "قفسه اصلی";

export function isShelfSchemeKind(value: string): value is ShelfSchemeKind {
  return (SHELF_SCHEME_KINDS as readonly string[]).includes(value);
}

export async function listLibrarySchemes(
  libraryID: string,
): Promise<ShelfScheme[]> {
  return db
    .select()
    .from(shelfSchemes)
    .where(
      and(
        eq(shelfSchemes.LibraryID, libraryID),
        eq(shelfSchemes.IsActive, true),
      ),
    )
    .orderBy(asc(shelfSchemes.CreatedDateTime));
}

export async function getScheme(
  shelfSchemeID: string,
): Promise<ShelfScheme | null> {
  const row = await db
    .select()
    .from(shelfSchemes)
    .where(
      and(
        eq(shelfSchemes.ShelfSchemeID, shelfSchemeID),
        eq(shelfSchemes.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return row ?? null;
}

export async function listSchemeShelves(
  shelfSchemeID: string,
): Promise<Shelf[]> {
  return db
    .select()
    .from(shelves)
    .where(
      and(eq(shelves.ShelfSchemeID, shelfSchemeID), eq(shelves.IsActive, true)),
    )
    .orderBy(asc(shelves.SortOrder), asc(shelves.CreatedDateTime));
}

async function createShelfInScheme(params: {
  shelfSchemeID: string;
  name: string;
  actorUserID: string;
  sortOrder?: number;
}): Promise<Shelf> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");
  const moderation = moderateLibraryName(name);
  if (moderation.status === "rejected") throw new Error("name_rejected");

  const existing = await listSchemeShelves(params.shelfSchemeID);
  const now = new Date().toISOString();
  const row: Shelf = {
    ShelfID: randomUUID(),
    ShelfSchemeID: params.shelfSchemeID,
    Name: name,
    SortOrder: params.sortOrder ?? existing.length,
    IsLocked: false,
    IsActive: true,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  };
  await db.insert(shelves).values(row);
  return row;
}

export async function createShelfScheme(params: {
  libraryID: string;
  actorUserID: string;
  name: string;
  schemeKind: ShelfSchemeKind;
  isDefault?: boolean;
  initialShelfName?: string;
}): Promise<{ scheme: ShelfScheme; shelf: Shelf }> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");
  const moderation = moderateLibraryName(name);
  if (moderation.status === "rejected") throw new Error("name_rejected");

  if (params.isDefault) {
    await clearDefaultSchemes(params.libraryID, params.actorUserID);
  }

  const now = new Date().toISOString();
  const scheme: ShelfScheme = {
    ShelfSchemeID: randomUUID(),
    LibraryID: params.libraryID,
    Name: name,
    SchemeKind: params.schemeKind,
    IsDefault: !!params.isDefault,
    IsActive: true,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  };
  await db.insert(shelfSchemes).values(scheme);

  const shelf = await createShelfInScheme({
    shelfSchemeID: scheme.ShelfSchemeID,
    name: params.initialShelfName?.trim() || DEFAULT_SHELF_NAME,
    actorUserID: params.actorUserID,
    sortOrder: 0,
  });

  return { scheme, shelf };
}

async function clearDefaultSchemes(libraryID: string, actorUserID: string) {
  const now = new Date().toISOString();
  await db
    .update(shelfSchemes)
    .set({
      IsDefault: false,
      ModifiedBy: actorUserID,
      ModifiedDateTime: now,
    })
    .where(
      and(
        eq(shelfSchemes.LibraryID, libraryID),
        eq(shelfSchemes.IsActive, true),
        eq(shelfSchemes.IsDefault, true),
      ),
    );
}

/** Ensure library has a default scheme (+ at least one shelf). */
export async function ensureDefaultScheme(
  libraryID: string,
  actorUserID: string,
): Promise<ShelfScheme> {
  const existingDefault = await db
    .select()
    .from(shelfSchemes)
    .where(
      and(
        eq(shelfSchemes.LibraryID, libraryID),
        eq(shelfSchemes.IsDefault, true),
        eq(shelfSchemes.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  if (existingDefault) {
    const shelfRows = await listSchemeShelves(existingDefault.ShelfSchemeID);
    if (shelfRows.length === 0) {
      await createShelfInScheme({
        shelfSchemeID: existingDefault.ShelfSchemeID,
        name: DEFAULT_SHELF_NAME,
        actorUserID,
        sortOrder: 0,
      });
    }
    return existingDefault;
  }

  const anyScheme = await db
    .select()
    .from(shelfSchemes)
    .where(
      and(
        eq(shelfSchemes.LibraryID, libraryID),
        eq(shelfSchemes.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  if (anyScheme) {
    const now = new Date().toISOString();
    await db
      .update(shelfSchemes)
      .set({
        IsDefault: true,
        ModifiedBy: actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(shelfSchemes.ShelfSchemeID, anyScheme.ShelfSchemeID));
    const shelfRows = await listSchemeShelves(anyScheme.ShelfSchemeID);
    if (shelfRows.length === 0) {
      await createShelfInScheme({
        shelfSchemeID: anyScheme.ShelfSchemeID,
        name: DEFAULT_SHELF_NAME,
        actorUserID,
        sortOrder: 0,
      });
    }
    return { ...anyScheme, IsDefault: true };
  }

  const created = await createShelfScheme({
    libraryID,
    actorUserID,
    name: DEFAULT_SCHEME_NAME,
    schemeKind: "custom",
    isDefault: true,
  });
  return created.scheme;
}

export async function setDefaultScheme(params: {
  libraryID: string;
  shelfSchemeID: string;
  actorUserID: string;
}): Promise<ShelfScheme> {
  const scheme = await getScheme(params.shelfSchemeID);
  if (!scheme || scheme.LibraryID !== params.libraryID) {
    throw new Error("not_found");
  }

  await clearDefaultSchemes(params.libraryID, params.actorUserID);
  const now = new Date().toISOString();
  await db
    .update(shelfSchemes)
    .set({
      IsDefault: true,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(shelfSchemes.ShelfSchemeID, params.shelfSchemeID));

  return { ...scheme, IsDefault: true };
}

export async function renameScheme(params: {
  shelfSchemeID: string;
  name: string;
  actorUserID: string;
}): Promise<ShelfScheme> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");
  const moderation = moderateLibraryName(name);
  if (moderation.status === "rejected") throw new Error("name_rejected");

  const scheme = await getScheme(params.shelfSchemeID);
  if (!scheme) throw new Error("not_found");

  const now = new Date().toISOString();
  await db
    .update(shelfSchemes)
    .set({
      Name: name,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(shelfSchemes.ShelfSchemeID, params.shelfSchemeID));

  return { ...scheme, Name: name };
}

export async function addShelf(params: {
  shelfSchemeID: string;
  name: string;
  actorUserID: string;
}): Promise<Shelf> {
  const scheme = await getScheme(params.shelfSchemeID);
  if (!scheme) throw new Error("not_found");
  return createShelfInScheme({
    shelfSchemeID: params.shelfSchemeID,
    name: params.name,
    actorUserID: params.actorUserID,
  });
}

export async function renameShelf(params: {
  shelfID: string;
  name: string;
  actorUserID: string;
}): Promise<Shelf> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");
  const moderation = moderateLibraryName(name);
  if (moderation.status === "rejected") throw new Error("name_rejected");

  const row = await db
    .select()
    .from(shelves)
    .where(and(eq(shelves.ShelfID, params.shelfID), eq(shelves.IsActive, true)))
    .limit(1)
    .then((rows) => rows[0]);
  if (!row) throw new Error("not_found");
  if (row.IsLocked) throw new Error("locked");

  const now = new Date().toISOString();
  await db
    .update(shelves)
    .set({
      Name: name,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(shelves.ShelfID, params.shelfID));

  return { ...row, Name: name };
}

export async function getOwnedSchemeForUser(
  ownerUserID: string,
  shelfSchemeID: string,
): Promise<ShelfScheme | null> {
  const row = await db
    .select({
      scheme: shelfSchemes,
    })
    .from(shelfSchemes)
    .innerJoin(libraries, eq(libraries.LibraryID, shelfSchemes.LibraryID))
    .where(
      and(
        eq(shelfSchemes.ShelfSchemeID, shelfSchemeID),
        eq(shelfSchemes.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
        eq(libraries.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return row?.scheme ?? null;
}

export async function getOwnedShelfForUser(
  ownerUserID: string,
  shelfID: string,
): Promise<{ shelf: Shelf; scheme: ShelfScheme } | null> {
  const row = await db
    .select({
      shelf: shelves,
      scheme: shelfSchemes,
    })
    .from(shelves)
    .innerJoin(
      shelfSchemes,
      eq(shelfSchemes.ShelfSchemeID, shelves.ShelfSchemeID),
    )
    .innerJoin(libraries, eq(libraries.LibraryID, shelfSchemes.LibraryID))
    .where(
      and(
        eq(shelves.ShelfID, shelfID),
        eq(shelves.IsActive, true),
        eq(shelfSchemes.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
        eq(libraries.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return row ? { shelf: row.shelf, scheme: row.scheme } : null;
}
