import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { brand } from "@/lib/brand";
import { db } from "@/lib/db";
import {
  libraries,
  type Library,
  type LibraryAccessLevel,
  type Shelf,
  type ShelfScheme,
} from "@/lib/db/schema";
import { moderateLibraryName } from "@/lib/moderation";
import { DEFAULT_SCHEME_NAME } from "@/lib/library-defaults";
import {
  createShelfScheme,
  ensureDefaultScheme,
  listSchemeShelves,
} from "@/lib/schemes";

/** Ensure the owner has a default library + default shelf scheme. */
export async function ensureDefaultLibrary(ownerUserID: string): Promise<Library> {
  const defaults = await db
    .select()
    .from(libraries)
    .where(
      and(
        eq(libraries.OwnerUserID, ownerUserID),
        eq(libraries.IsDefault, true),
        eq(libraries.IsActive, true),
      ),
    )
    .orderBy(asc(libraries.CreatedDateTime));

  const existingDefault = defaults[0];
  if (defaults.length > 1) {
    const now = new Date().toISOString();
    for (const extra of defaults.slice(1)) {
      await db
        .update(libraries)
        .set({
          IsDefault: false,
          ModifiedBy: ownerUserID,
          ModifiedDateTime: now,
        })
        .where(eq(libraries.LibraryID, extra.LibraryID));
    }
  }

  if (existingDefault) {
    await ensureDefaultScheme(existingDefault.LibraryID, ownerUserID);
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
    await ensureDefaultScheme(anyActive.LibraryID, ownerUserID);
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

/** Read the owner's libraries once; fall back to the original repair logic if needed. */
export async function ensureDefaultLibraryWithList(
  ownerUserID: string,
): Promise<{ defaultLibrary: Library; libraries: Library[] }> {
  const owned = await listOwnerLibraries(ownerUserID);
  const defaults = owned.filter((lib) => lib.IsDefault);
  if (defaults.length === 1) {
    const defaultLibrary = defaults[0]!;
    await ensureDefaultScheme(defaultLibrary.LibraryID, ownerUserID);
    return { defaultLibrary, libraries: owned };
  }
  const defaultLibrary = await ensureDefaultLibrary(ownerUserID);
  return { defaultLibrary, libraries: await listOwnerLibraries(ownerUserID) };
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

export async function createLibrary(params: {
  ownerUserID: string;
  name: string;
  accessLevel: LibraryAccessLevel;
  isDefault?: boolean;
}): Promise<{ library: Library; scheme: ShelfScheme; shelf: Shelf }> {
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
  const { scheme, shelf } = await createShelfScheme({
    libraryID,
    actorUserID: params.ownerUserID,
    name: DEFAULT_SCHEME_NAME,
    schemeKind: "custom",
    isDefault: true,
  });
  return { library, scheme, shelf };
}

export async function renameLibrary(params: {
  libraryID: string;
  ownerUserID: string;
  name: string;
}): Promise<Library> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");
  const moderation = moderateLibraryName(name);
  if (moderation.status === "rejected") throw new Error("name_rejected");

  const library = await getOwnedLibrary(params.ownerUserID, params.libraryID);
  if (!library) throw new Error("not_found");

  const now = new Date().toISOString();
  await db
    .update(libraries)
    .set({
      Name: name,
      NameModerationStatus: moderation.status,
      ModifiedBy: params.ownerUserID,
      ModifiedDateTime: now,
    })
    .where(eq(libraries.LibraryID, params.libraryID));

  return {
    ...library,
    Name: name,
    NameModerationStatus: moderation.status,
  };
}

export async function softDeleteLibrary(params: {
  libraryID: string;
  ownerUserID: string;
}): Promise<void> {
  const library = await getOwnedLibrary(params.ownerUserID, params.libraryID);
  if (!library) throw new Error("not_found");

  const owned = await listOwnerLibraries(params.ownerUserID);
  if (owned.length <= 1) throw new Error("last_library");

  const now = new Date().toISOString();
  if (library.IsDefault) {
    const nextDefault = owned.find((l) => l.LibraryID !== library.LibraryID);
    if (!nextDefault) throw new Error("last_library");
    await db
      .update(libraries)
      .set({
        IsDefault: true,
        ModifiedBy: params.ownerUserID,
        ModifiedDateTime: now,
      })
      .where(eq(libraries.LibraryID, nextDefault.LibraryID));
  }

  await db
    .update(libraries)
    .set({
      IsActive: false,
      IsDefault: false,
      ModifiedBy: params.ownerUserID,
      ModifiedDateTime: now,
    })
    .where(eq(libraries.LibraryID, params.libraryID));
}

export async function setDefaultLibrary(params: {
  libraryID: string;
  ownerUserID: string;
}): Promise<Library> {
  const library = await getOwnedLibrary(params.ownerUserID, params.libraryID);
  if (!library) throw new Error("not_found");

  const now = new Date().toISOString();
  await db
    .update(libraries)
    .set({
      IsDefault: false,
      ModifiedBy: params.ownerUserID,
      ModifiedDateTime: now,
    })
    .where(
      and(
        eq(libraries.OwnerUserID, params.ownerUserID),
        eq(libraries.IsActive, true),
        eq(libraries.IsDefault, true),
      ),
    );

  await db
    .update(libraries)
    .set({
      IsDefault: true,
      ModifiedBy: params.ownerUserID,
      ModifiedDateTime: now,
    })
    .where(eq(libraries.LibraryID, params.libraryID));

  return { ...library, IsDefault: true };
}

export async function getLibraryHomeSurface(
  ownerUserID: string,
  libraryID: string,
): Promise<{
  library: Library;
  scheme: ShelfScheme;
  shelves: Shelf[];
} | null> {
  const library = await getOwnedLibrary(ownerUserID, libraryID);
  if (!library) return null;
  const scheme = await ensureDefaultScheme(library.LibraryID, ownerUserID);
  const shelfRows = await listSchemeShelves(scheme.ShelfSchemeID);
  return { library, scheme, shelves: shelfRows };
}

export { accessLevelLabelFa } from "@/lib/access-labels";
