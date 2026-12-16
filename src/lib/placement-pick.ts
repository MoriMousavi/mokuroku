/**
 * Client-safe placement helpers (no DB / Node imports).
 * Prefer these from UI; server code may re-export via `@/lib/placements`.
 */

export type BookPlacementView = {
  BookPlacementID: string;
  LibraryID: string;
  LibraryName: string;
  ShelfID: string | null;
  ShelfName: string | null;
  ShelfSchemeID: string | null;
};

/**
 * Pick the placement the detail/edit UI should bind for one library.
 * Prefer a real shelf on the active scheme; never let a null «unshelved»
 * marker hide a named shelf when both rows exist for the same library.
 */
export function pickPlacementForLibrary(
  placements: BookPlacementView[],
  libraryID: string,
  preferredSchemeID?: string,
): BookPlacementView | undefined {
  const forLib = placements.filter((p) => p.LibraryID === libraryID);
  if (forLib.length === 0) return undefined;

  const shelved = forLib.filter((p) => !!p.ShelfID);
  const pool = shelved.length > 0 ? shelved : forLib;
  const preferred = (preferredSchemeID ?? "").trim();
  if (preferred) {
    const onScheme = pool.find((p) => p.ShelfSchemeID === preferred);
    if (onScheme) return onScheme;
  }
  return pool[0];
}
