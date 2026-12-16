import { randomUUID } from "node:crypto";
import { and, asc, eq, max } from "drizzle-orm";
import { db } from "@/lib/db";
import { cachedQuery, invalidateCache } from "@/lib/db/query-cache";
import {
  bookPlacements,
  books,
  libraries,
  shelfSchemes,
  shelves,
  SHELF_SCHEME_KINDS,
  type Shelf,
  type ShelfScheme,
  type ShelfSchemeKind,
} from "@/lib/db/schema";
import {
  DEFAULT_SCHEME_NAME,
  DEFAULT_SHELF_NAME,
} from "@/lib/library-defaults";
import { moderateLibraryName } from "@/lib/moderation";

export { DEFAULT_SCHEME_NAME, DEFAULT_SHELF_NAME };

const READ_TTL_MS = 8_000;

export function isShelfSchemeKind(value: string): value is ShelfSchemeKind {
  return (SHELF_SCHEME_KINDS as readonly string[]).includes(value);
}

function bumpLibraryReads(libraryID: string) {
  invalidateCache(`schemes:${libraryID}`);
}

function bumpSchemeReads(shelfSchemeID: string, libraryID?: string) {
  invalidateCache(`shelves:${shelfSchemeID}`);
  if (libraryID) bumpLibraryReads(libraryID);
}

export async function listLibrarySchemes(
  libraryID: string,
): Promise<ShelfScheme[]> {
  return cachedQuery(`schemes:${libraryID}`, READ_TTL_MS, () =>
    db
      .select()
      .from(shelfSchemes)
      .where(
        and(
          eq(shelfSchemes.LibraryID, libraryID),
          eq(shelfSchemes.IsActive, true),
        ),
      )
      .orderBy(asc(shelfSchemes.CreatedDateTime)),
  );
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
  return cachedQuery(`shelves:${shelfSchemeID}`, READ_TTL_MS, () =>
    db
      .select()
      .from(shelves)
      .where(
        and(
          eq(shelves.ShelfSchemeID, shelfSchemeID),
          eq(shelves.IsActive, true),
        ),
      )
      .orderBy(asc(shelves.SortOrder), asc(shelves.CreatedDateTime)),
  );
}

async function nextShelfSortOrder(shelfSchemeID: string): Promise<number> {
  const row = await db
    .select({ maxOrder: max(shelves.SortOrder) })
    .from(shelves)
    .where(
      and(eq(shelves.ShelfSchemeID, shelfSchemeID), eq(shelves.IsActive, true)),
    )
    .then((rows) => rows[0]);
  return (row?.maxOrder ?? -1) + 1;
}

async function createShelfInScheme(params: {
  shelfSchemeID: string;
  name: string;
  actorUserID: string;
  sortOrder?: number;
  libraryID?: string;
}): Promise<Shelf> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");
  const moderation = moderateLibraryName(name);
  if (moderation.status === "rejected") throw new Error("name_rejected");

  const sortOrder =
    params.sortOrder ?? (await nextShelfSortOrder(params.shelfSchemeID));
  const now = new Date().toISOString();
  const row: Shelf = {
    ShelfID: randomUUID(),
    ShelfSchemeID: params.shelfSchemeID,
    Name: name,
    SortOrder: sortOrder,
    IsLocked: false,
    IsActive: true,
    LayoutJson: "{\"Version\":1,\"Blocks\":[]}",
    ViewMode: "spine",
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  };
  await db.insert(shelves).values(row);
  bumpSchemeReads(params.shelfSchemeID, params.libraryID);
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
    GridColumns: 1,
    GridRows: 0,
    UseCoverImageOnSpine: true,
    IsActive: true,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  };
  await db.insert(shelfSchemes).values(scheme);
  bumpLibraryReads(params.libraryID);

  const shelf = await createShelfInScheme({
    shelfSchemeID: scheme.ShelfSchemeID,
    name: params.initialShelfName?.trim() || DEFAULT_SHELF_NAME,
    actorUserID: params.actorUserID,
    sortOrder: 0,
    libraryID: params.libraryID,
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
  bumpLibraryReads(libraryID);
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
    bumpLibraryReads(libraryID);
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

  bumpLibraryReads(params.libraryID);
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

  bumpLibraryReads(scheme.LibraryID);
  return { ...scheme, Name: name };
}

export async function updateSchemeGrid(params: {
  shelfSchemeID: string;
  actorUserID: string;
  gridColumns?: number;
  gridRows?: number;
  useCoverImageOnSpine?: boolean;
}): Promise<ShelfScheme> {
  const scheme = await getScheme(params.shelfSchemeID);
  if (!scheme) throw new Error("not_found");

  const gridColumns = clampInt(
    params.gridColumns ?? scheme.GridColumns ?? 1,
    1,
    6,
  );
  const gridRows = clampInt(params.gridRows ?? scheme.GridRows ?? 0, 0, 8);
  const useCoverImageOnSpine =
    params.useCoverImageOnSpine ?? scheme.UseCoverImageOnSpine ?? true;
  const now = new Date().toISOString();
  await db
    .update(shelfSchemes)
    .set({
      GridColumns: gridColumns,
      GridRows: gridRows,
      UseCoverImageOnSpine: useCoverImageOnSpine,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(shelfSchemes.ShelfSchemeID, params.shelfSchemeID));

  // Rows×cols is how users set shelf count in Settings; create missing shelves
  // (never delete — books may already sit on extras).
  if (gridRows > 0) {
    const target = gridRows * gridColumns;
    const existing = await listSchemeShelves(params.shelfSchemeID);
    for (let i = existing.length; i < target; i += 1) {
      const name = i === 0 ? DEFAULT_SHELF_NAME : `قفسه ${i + 1}`;
      await createShelfInScheme({
        shelfSchemeID: params.shelfSchemeID,
        name,
        actorUserID: params.actorUserID,
        sortOrder: i,
        libraryID: scheme.LibraryID,
      });
    }
  }

  bumpLibraryReads(scheme.LibraryID);
  return {
    ...scheme,
    GridColumns: gridColumns,
    GridRows: gridRows,
    UseCoverImageOnSpine: useCoverImageOnSpine,
  };
}

export async function reorderShelves(params: {
  shelfSchemeID: string;
  orderedShelfIDs: string[];
  actorUserID: string;
}): Promise<Shelf[]> {
  const scheme = await getScheme(params.shelfSchemeID);
  if (!scheme) throw new Error("not_found");

  const existing = await listSchemeShelves(params.shelfSchemeID);
  const byId = new Map(existing.map((s) => [s.ShelfID, s]));
  const ordered = params.orderedShelfIDs.filter((id) => byId.has(id));
  if (ordered.length !== existing.length) {
    throw new Error("invalid_order");
  }

  const now = new Date().toISOString();
  for (let i = 0; i < ordered.length; i++) {
    await db
      .update(shelves)
      .set({
        SortOrder: i,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(shelves.ShelfID, ordered[i]!));
  }

  bumpSchemeReads(params.shelfSchemeID, scheme.LibraryID);
  return listSchemeShelves(params.shelfSchemeID);
}

function clampInt(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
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
    libraryID: scheme.LibraryID,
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

  bumpSchemeReads(row.ShelfSchemeID);
  return { ...row, Name: name };
}

export async function updateShelfPresentation(params: {
  shelfID: string;
  actorUserID: string;
  viewMode?: "spine" | "list";
}): Promise<Shelf> {
  const owned = await getOwnedShelfForUser(params.actorUserID, params.shelfID);
  if (!owned) throw new Error("not_found");

  const now = new Date().toISOString();
  const patch: Partial<Shelf> = {
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  };
  if (params.viewMode !== undefined) {
    patch.ViewMode = params.viewMode === "list" ? "list" : "spine";
  }

  await db
    .update(shelves)
    .set(patch)
    .where(eq(shelves.ShelfID, params.shelfID));

  bumpSchemeReads(owned.scheme.ShelfSchemeID, owned.scheme.LibraryID);
  return { ...owned.shelf, ...patch };
}

export async function softDeleteShelf(params: {
  shelfID: string;
  actorUserID: string;
}): Promise<void> {
  const owned = await getOwnedShelfForUser(params.actorUserID, params.shelfID);
  if (!owned) throw new Error("not_found");
  if (owned.shelf.IsLocked) throw new Error("locked");

  const siblings = await listSchemeShelves(owned.scheme.ShelfSchemeID);
  if (siblings.length <= 1) throw new Error("last_shelf");

  const now = new Date().toISOString();
  await db
    .update(books)
    .set({
      ShelfID: null,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.ShelfID, params.shelfID));

  await db
    .update(bookPlacements)
    .set({
      ShelfID: null,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(bookPlacements.ShelfID, params.shelfID));

  await db
    .update(shelves)
    .set({
      IsActive: false,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(shelves.ShelfID, params.shelfID));

  bumpSchemeReads(owned.scheme.ShelfSchemeID, owned.scheme.LibraryID);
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
