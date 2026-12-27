import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { setCachedQuery } from "@/lib/db/query-cache";
import {
  libraries,
  shelfSchemes,
  shelves,
  type Library,
  type Shelf,
  type ShelfScheme,
} from "@/lib/db/schema";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import {
  ensureDefaultScheme,
  listLibrarySchemes,
  listSchemeShelves,
} from "@/lib/schemes";

/** Load owned libraries, schemes, and shelves together; repair only missing defaults. */
export async function loadDefaultLibrarySurface(userID: string): Promise<{
  defaultLibrary: Library;
  libraries: Library[];
  schemes: ShelfScheme[];
  defaultScheme: ShelfScheme;
  shelfRows: Shelf[];
}> {
  const rows = await db
    .select({
      library: libraries,
      scheme: shelfSchemes,
      shelf: shelves,
    })
    .from(libraries)
    .leftJoin(
      shelfSchemes,
      and(
        eq(shelfSchemes.LibraryID, libraries.LibraryID),
        eq(shelfSchemes.IsActive, true),
      ),
    )
    .leftJoin(
      shelves,
      and(
        eq(shelves.ShelfSchemeID, shelfSchemes.ShelfSchemeID),
        eq(shelves.IsActive, true),
      ),
    )
    .where(and(eq(libraries.OwnerUserID, userID), eq(libraries.IsActive, true)))
    .orderBy(
      asc(libraries.CreatedDateTime),
      asc(shelfSchemes.CreatedDateTime),
      asc(shelves.SortOrder),
      asc(shelves.CreatedDateTime),
    );

  const libraryMap = new Map<string, Library>();
  for (const row of rows) {
    if (!libraryMap.has(row.library.LibraryID)) {
      libraryMap.set(row.library.LibraryID, row.library);
    }
  }
  const owned = [...libraryMap.values()];
  const defaults = owned.filter((lib) => lib.IsDefault);

  if (defaults.length === 1) {
    const defaultLibrary = defaults[0]!;
    const schemeMap = new Map<string, ShelfScheme>();
    const shelfMap = new Map<string, Shelf>();
    for (const row of rows) {
      if (row.library.LibraryID !== defaultLibrary.LibraryID) continue;
      if (row.scheme && !schemeMap.has(row.scheme.ShelfSchemeID)) {
        schemeMap.set(row.scheme.ShelfSchemeID, row.scheme);
      }
      if (row.shelf && !shelfMap.has(row.shelf.ShelfID)) {
        shelfMap.set(row.shelf.ShelfID, row.shelf);
      }
    }
    const schemes = [...schemeMap.values()];
    const defaultScheme = schemes.find((s) => s.IsDefault);
    if (defaultScheme) {
      const shelfRows = [...shelfMap.values()].filter(
        (s) => s.ShelfSchemeID === defaultScheme.ShelfSchemeID,
      );
      if (shelfRows.length > 0) {
        setCachedQuery(`schemes:${defaultLibrary.LibraryID}`, 8_000, schemes);
        setCachedQuery(`shelves:${defaultScheme.ShelfSchemeID}`, 8_000, shelfRows);
        return {
          defaultLibrary,
          libraries: owned,
          schemes,
          defaultScheme,
          shelfRows,
        };
      }
    }
  }

  // Missing or duplicate defaults: preserve the original creation and repair path.
  const defaultLibrary = await ensureDefaultLibrary(userID);
  const [libraryList, schemes] = await Promise.all([
    listOwnerLibraries(userID),
    listLibrarySchemes(defaultLibrary.LibraryID),
  ]);
  let defaultScheme = schemes.find((s) => s.IsDefault) ?? schemes[0] ?? null;
  if (!defaultScheme) {
    defaultScheme = await ensureDefaultScheme(defaultLibrary.LibraryID, userID);
  }
  const shelfRows = await listSchemeShelves(defaultScheme.ShelfSchemeID);
  return {
    defaultLibrary,
    libraries: libraryList,
    schemes: schemes.length > 0 ? schemes : [defaultScheme],
    defaultScheme,
    shelfRows,
  };
}
