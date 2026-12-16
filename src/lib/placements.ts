import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, max } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookPlacements,
  books,
  libraries,
  shelfSchemes,
  shelves,
} from "@/lib/db/schema";
import { getOwnedLibrary } from "@/lib/libraries";
import { normalizeNameKey } from "@/lib/name-key";
import { mapPublisherPhotosByNames } from "@/lib/publishers";
import { getOwnedShelfForUser } from "@/lib/schemes";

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

async function getOwnedBookRow(ownerUserID: string, bookID: string) {
  return db
    .select({ book: books })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.BookID, bookID),
        eq(books.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
        eq(libraries.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]?.book ?? null);
}

export async function listPlacementsForBook(
  bookID: string,
): Promise<BookPlacementView[]> {
  const rows = await db
    .select({
      BookPlacementID: bookPlacements.BookPlacementID,
      LibraryID: bookPlacements.LibraryID,
      LibraryName: libraries.Name,
      ShelfID: bookPlacements.ShelfID,
      ShelfName: shelves.Name,
      ShelfSchemeID: shelves.ShelfSchemeID,
    })
    .from(bookPlacements)
    .innerJoin(libraries, eq(libraries.LibraryID, bookPlacements.LibraryID))
    .leftJoin(shelves, eq(shelves.ShelfID, bookPlacements.ShelfID))
    .where(eq(bookPlacements.BookID, bookID))
    .orderBy(asc(libraries.Name));

  return rows.map((r) => ({
    BookPlacementID: r.BookPlacementID,
    LibraryID: r.LibraryID,
    LibraryName: r.LibraryName,
    ShelfID: r.ShelfID ?? null,
    ShelfName: r.ShelfName ?? null,
    ShelfSchemeID: r.ShelfSchemeID ?? null,
  }));
}

export async function upsertBookPlacement(params: {
  actorUserID: string;
  bookID: string;
  libraryID: string;
  shelfID: string | null;
}): Promise<BookPlacementView[]> {
  const book = await getOwnedBookRow(params.actorUserID, params.bookID);
  if (!book) throw new Error("not_found");

  const lib = await getOwnedLibrary(params.actorUserID, params.libraryID);
  if (!lib) throw new Error("invalid_library");

  let nextShelfID: string | null = null;
  if (params.shelfID) {
    const ownedShelf = await getOwnedShelfForUser(
      params.actorUserID,
      params.shelfID,
    );
    if (!ownedShelf || ownedShelf.scheme.LibraryID !== params.libraryID) {
      throw new Error("invalid_shelf");
    }
    nextShelfID = ownedShelf.shelf.ShelfID;
  }

  const now = new Date().toISOString();

  // Detail UI still picks one shelf for a library view; only replace
  // placements that share the target shelf's scheme (keep other layouts).
  // Also drop null «unshelved» markers so they cannot shadow a named shelf.
  if (nextShelfID) {
    const target = await getOwnedShelfForUser(
      params.actorUserID,
      nextShelfID,
    );
    if (target) {
      const schemeShelfIDs = await db
        .select({ ShelfID: shelves.ShelfID })
        .from(shelves)
        .where(
          and(
            eq(shelves.ShelfSchemeID, target.scheme.ShelfSchemeID),
            eq(shelves.IsActive, true),
          ),
        )
        .then((rows) => rows.map((r) => r.ShelfID));
      const rows = await db
        .select()
        .from(bookPlacements)
        .where(
          and(
            eq(bookPlacements.BookID, params.bookID),
            eq(bookPlacements.LibraryID, params.libraryID),
          ),
        );
      for (const row of rows) {
        if (!row.ShelfID) {
          await db
            .delete(bookPlacements)
            .where(eq(bookPlacements.BookPlacementID, row.BookPlacementID));
          continue;
        }
        if (!schemeShelfIDs.includes(row.ShelfID)) continue;
        if (row.ShelfID === nextShelfID) continue;
        await db
          .delete(bookPlacements)
          .where(eq(bookPlacements.BookPlacementID, row.BookPlacementID));
      }
    }
    await upsertShelfPlacement({
      actorUserID: params.actorUserID,
      bookID: params.bookID,
      libraryID: params.libraryID,
      shelfID: nextShelfID,
    });
  } else {
    // Unshelved marker: keep one null-shelf row for the library, drop others.
    const rows = await db
      .select()
      .from(bookPlacements)
      .where(
        and(
          eq(bookPlacements.BookID, params.bookID),
          eq(bookPlacements.LibraryID, params.libraryID),
        ),
      );
    for (const row of rows) {
      await db
        .delete(bookPlacements)
        .where(eq(bookPlacements.BookPlacementID, row.BookPlacementID));
    }
    await db.insert(bookPlacements).values({
      BookPlacementID: randomUUID(),
      BookID: params.bookID,
      LibraryID: params.libraryID,
      ShelfID: null,
      SortOrder: 0,
      CreatedBy: params.actorUserID,
      CreatedDateTime: now,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    });
  }

  if (params.libraryID === book.LibraryID) {
    await db
      .update(books)
      .set({
        ShelfID: nextShelfID,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(books.BookID, params.bookID));
  }

  return listPlacementsForBook(params.bookID);
}

export async function removeBookPlacement(params: {
  actorUserID: string;
  bookID: string;
  libraryID: string;
}): Promise<BookPlacementView[]> {
  const book = await getOwnedBookRow(params.actorUserID, params.bookID);
  if (!book) throw new Error("not_found");
  const lib = await getOwnedLibrary(params.actorUserID, params.libraryID);
  if (!lib) throw new Error("invalid_library");

  // Replace shelf rows with a null marker so catalog/auto-scheme sync
  // does not treat the book as "unassigned" and put it back on a shelf.
  await ensureUnshelvedPlacement({
    bookID: params.bookID,
    libraryID: params.libraryID,
    actorUserID: params.actorUserID,
  });

  const now = new Date().toISOString();
  if (params.libraryID === book.LibraryID) {
    await db
      .update(books)
      .set({
        ShelfID: null,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(books.BookID, params.bookID));
  }

  return listPlacementsForBook(params.bookID);
}

export type ShelfBookRow = {
  BookID: string;
  Title: string;
  Author: string;
  Publisher: string;
  CoverPath: string | null;
  CoverColor: string;
  UserRating: number | null;
  MasterpieceTier: string;
  ShelfID: string | null;
  SortOrder: number;
  PublisherPhotoPath: string | null;
  PageCount: number | null;
  TrimSize: string;
  VolumeNumber: string;
  TotalVolumes: string;
  ReadingStatus: string;
  ReadingProgressPercent: number;
};

async function attachPublisherLogos(
  rows: Array<Omit<ShelfBookRow, "PublisherPhotoPath">>,
): Promise<ShelfBookRow[]> {
  const photos = await mapPublisherPhotosByNames(rows.map((r) => r.Publisher));
  return rows.map((row) => ({
    ...row,
    PublisherPhotoPath:
      photos.get(normalizeNameKey(row.Publisher)) ?? null,
  }));
}

export async function listShelfBooksForLibrary(
  libraryID: string,
  /** When set, only return placements on these shelves (current scheme). */
  schemeShelfIDs?: string[],
): Promise<ShelfBookRow[]> {
  const placed = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      Publisher: books.Publisher,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
      UserRating: books.UserRating,
      MasterpieceTier: books.MasterpieceTier,
      PageCount: books.PageCount,
      TrimSize: books.TrimSize,
      VolumeNumber: books.VolumeNumber,
      TotalVolumes: books.TotalVolumes,
      ReadingStatus: books.ReadingStatus,
      ReadingProgressPercent: books.ReadingProgressPercent,
      ShelfID: bookPlacements.ShelfID,
      SortOrder: bookPlacements.SortOrder,
    })
    .from(bookPlacements)
    .innerJoin(books, eq(books.BookID, bookPlacements.BookID))
    .where(
      and(
        eq(bookPlacements.LibraryID, libraryID),
        eq(books.IsActive, true),
        // Queue-only / unshelved markers (ShelfID null) are not library shelf rows.
        schemeShelfIDs && schemeShelfIDs.length > 0
          ? inArray(bookPlacements.ShelfID, schemeShelfIDs)
          : undefined,
      ),
    )
    .orderBy(asc(bookPlacements.SortOrder), asc(books.Title));

  const scoped = placed.filter((r) => !!r.ShelfID);

  if (scoped.length > 0) {
    // Keep one row per book+shelf (multi-scheme); drop duplicate placement rows.
    const seenShelf = new Set<string>();
    const out: Array<Omit<ShelfBookRow, "PublisherPhotoPath">> = [];
    for (const r of scoped) {
      const key = `${r.BookID}:${r.ShelfID}`;
      if (seenShelf.has(key)) continue;
      seenShelf.add(key);
      out.push({
        BookID: r.BookID,
        Title: r.Title,
        Author: r.Author,
        Publisher: r.Publisher ?? "",
        CoverPath: r.CoverPath ?? null,
        CoverColor: r.CoverColor ?? "",
        UserRating: r.UserRating ?? null,
        MasterpieceTier: r.MasterpieceTier ?? "",
        PageCount: r.PageCount ?? null,
        TrimSize: r.TrimSize ?? "",
        VolumeNumber: r.VolumeNumber ?? "",
        TotalVolumes: r.TotalVolumes ?? "",
        ReadingStatus: r.ReadingStatus ?? "unread",
        ReadingProgressPercent: r.ReadingProgressPercent ?? 0,
        ShelfID: r.ShelfID ?? null,
        SortOrder: r.SortOrder ?? 0,
      });
    }
    return attachPublisherLogos(out);
  }

  const legacy = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      Publisher: books.Publisher,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
      UserRating: books.UserRating,
      MasterpieceTier: books.MasterpieceTier,
      PageCount: books.PageCount,
      TrimSize: books.TrimSize,
      VolumeNumber: books.VolumeNumber,
      TotalVolumes: books.TotalVolumes,
      ReadingStatus: books.ReadingStatus,
      ReadingProgressPercent: books.ReadingProgressPercent,
      ShelfID: books.ShelfID,
    })
    .from(books)
    .where(
      and(
        eq(books.LibraryID, libraryID),
        eq(books.IsActive, true),
        isNotNull(books.ShelfID),
      ),
    )
    .orderBy(asc(books.Title));

  return attachPublisherLogos(
    legacy.map((r, index) => ({
      BookID: r.BookID,
      Title: r.Title,
      Author: r.Author,
      Publisher: r.Publisher ?? "",
      CoverPath: r.CoverPath ?? null,
      CoverColor: r.CoverColor ?? "",
      UserRating: r.UserRating ?? null,
      MasterpieceTier: r.MasterpieceTier ?? "",
      PageCount: r.PageCount ?? null,
      TrimSize: r.TrimSize ?? "",
      VolumeNumber: r.VolumeNumber ?? "",
      TotalVolumes: r.TotalVolumes ?? "",
      ReadingStatus: r.ReadingStatus ?? "unread",
      ReadingProgressPercent: r.ReadingProgressPercent ?? 0,
      ShelfID: r.ShelfID ?? null,
      SortOrder: index,
    })),
  );
}

/** Persist shelf membership + order for one or more shelves (multi-scheme safe). */
export async function applyShelfBookOrders(params: {
  libraryID: string;
  actorUserID: string;
  shelves: Array<{ shelfID: string; order: string[] }>;
}): Promise<void> {
  const lib = await getOwnedLibrary(params.actorUserID, params.libraryID);
  if (!lib) throw new Error("not_found");

  const now = new Date().toISOString();
  const shelfIDs = params.shelves.map((s) => s.shelfID);
  if (shelfIDs.length === 0) return;

  // One ownership join for every target shelf (was N×getOwnedShelfForUser).
  const ownedShelfRows = await db
    .select({
      ShelfID: shelves.ShelfID,
      ShelfSchemeID: shelves.ShelfSchemeID,
      LibraryID: shelfSchemes.LibraryID,
    })
    .from(shelves)
    .innerJoin(
      shelfSchemes,
      eq(shelfSchemes.ShelfSchemeID, shelves.ShelfSchemeID),
    )
    .innerJoin(libraries, eq(libraries.LibraryID, shelfSchemes.LibraryID))
    .where(
      and(
        inArray(shelves.ShelfID, shelfIDs),
        eq(shelves.IsActive, true),
        eq(shelfSchemes.IsActive, true),
        eq(libraries.OwnerUserID, params.actorUserID),
        eq(libraries.IsActive, true),
      ),
    );

  const shelfMeta = new Map(
    ownedShelfRows.map((r) => [
      r.ShelfID,
      { ShelfSchemeID: r.ShelfSchemeID, LibraryID: r.LibraryID },
    ]),
  );
  for (const shelfID of shelfIDs) {
    const meta = shelfMeta.get(shelfID);
    if (!meta || meta.LibraryID !== params.libraryID) {
      throw new Error("invalid_shelf");
    }
  }

  const allBookIDs = [
    ...new Set(params.shelves.flatMap((s) => s.order)),
  ];

  const ownedBookRows =
    allBookIDs.length === 0
      ? []
      : await db
          .select({
            BookID: books.BookID,
            LibraryID: books.LibraryID,
          })
          .from(books)
          .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
          .where(
            and(
              inArray(books.BookID, allBookIDs),
              eq(books.IsActive, true),
              eq(libraries.OwnerUserID, params.actorUserID),
              eq(libraries.IsActive, true),
            ),
          );
  const ownedBooks = new Map(
    ownedBookRows.map((r) => [r.BookID, r.LibraryID]),
  );

  const schemeIDs = [
    ...new Set([...shelfMeta.values()].map((m) => m.ShelfSchemeID)),
  ];
  const schemeShelfRows = await db
    .select({
      ShelfID: shelves.ShelfID,
      ShelfSchemeID: shelves.ShelfSchemeID,
    })
    .from(shelves)
    .where(
      and(
        inArray(shelves.ShelfSchemeID, schemeIDs),
        eq(shelves.IsActive, true),
      ),
    );
  const schemeShelfSets = new Map<string, Set<string>>();
  for (const row of schemeShelfRows) {
    const set = schemeShelfSets.get(row.ShelfSchemeID) ?? new Set<string>();
    set.add(row.ShelfID);
    schemeShelfSets.set(row.ShelfSchemeID, set);
  }

  const onAffectedShelves = await db
    .select({
      BookPlacementID: bookPlacements.BookPlacementID,
      BookID: bookPlacements.BookID,
      ShelfID: bookPlacements.ShelfID,
      SortOrder: bookPlacements.SortOrder,
    })
    .from(bookPlacements)
    .where(
      and(
        eq(bookPlacements.LibraryID, params.libraryID),
        inArray(bookPlacements.ShelfID, shelfIDs),
      ),
    );

  const placementsByShelf = new Map<
    string,
    Array<{
      BookPlacementID: string;
      BookID: string;
      SortOrder: number;
    }>
  >();
  for (const row of onAffectedShelves) {
    if (!row.ShelfID) continue;
    const list = placementsByShelf.get(row.ShelfID) ?? [];
    list.push({
      BookPlacementID: row.BookPlacementID,
      BookID: row.BookID,
      SortOrder: row.SortOrder ?? 0,
    });
    placementsByShelf.set(row.ShelfID, list);
  }

  const bookPlacementsInLibrary =
    allBookIDs.length === 0
      ? []
      : await db
          .select({
            BookPlacementID: bookPlacements.BookPlacementID,
            BookID: bookPlacements.BookID,
            ShelfID: bookPlacements.ShelfID,
          })
          .from(bookPlacements)
          .where(
            and(
              eq(bookPlacements.LibraryID, params.libraryID),
              inArray(bookPlacements.BookID, allBookIDs),
            ),
          );

  const deleteIDs = new Set<string>();
  const sortUpdates: Array<{ BookPlacementID: string; SortOrder: number }> =
    [];
  const inserts: Array<{
    BookPlacementID: string;
    BookID: string;
    ShelfID: string;
    SortOrder: number;
  }> = [];
  const homeShelfByBook = new Map<string, string>();

  for (const shelf of params.shelves) {
    const meta = shelfMeta.get(shelf.shelfID)!;
    const schemeShelfIDs =
      schemeShelfSets.get(meta.ShelfSchemeID) ?? new Set<string>();
    const keep = new Set(
      shelf.order.filter((bookID) => ownedBooks.has(bookID)),
    );
    const onShelf = placementsByShelf.get(shelf.shelfID) ?? [];
    const onShelfByBook = new Map(onShelf.map((r) => [r.BookID, r]));

    for (const row of onShelf) {
      if (!keep.has(row.BookID)) deleteIDs.add(row.BookPlacementID);
    }

    for (let i = 0; i < shelf.order.length; i++) {
      const bookID = shelf.order[i]!;
      const bookLibraryID = ownedBooks.get(bookID);
      if (!bookLibraryID) continue;

      const existing = onShelfByBook.get(bookID);
      if (existing && !deleteIDs.has(existing.BookPlacementID)) {
        if (existing.SortOrder !== i) {
          sortUpdates.push({
            BookPlacementID: existing.BookPlacementID,
            SortOrder: i,
          });
        }
      } else {
        for (const sib of bookPlacementsInLibrary) {
          if (sib.BookID !== bookID) continue;
          // Drop unshelved markers and other shelves in this scheme.
          if (!sib.ShelfID || !schemeShelfIDs.has(sib.ShelfID)) {
            if (!sib.ShelfID) deleteIDs.add(sib.BookPlacementID);
            continue;
          }
          if (sib.ShelfID === shelf.shelfID) continue;
          deleteIDs.add(sib.BookPlacementID);
        }
        // Also drop a same-shelf row marked for removal so we re-insert cleanly.
        const staleSameShelf = onShelfByBook.get(bookID);
        if (staleSameShelf) deleteIDs.add(staleSameShelf.BookPlacementID);

        inserts.push({
          BookPlacementID: randomUUID(),
          BookID: bookID,
          ShelfID: shelf.shelfID,
          SortOrder: i,
        });
      }

      // Book is on a real shelf again — drop any leftover null markers.
      for (const sib of bookPlacementsInLibrary) {
        if (sib.BookID !== bookID) continue;
        if (!sib.ShelfID) deleteIDs.add(sib.BookPlacementID);
      }

      if (bookLibraryID === params.libraryID) {
        homeShelfByBook.set(bookID, shelf.shelfID);
      }
    }
  }

  const deleteList = [...deleteIDs];
  if (deleteList.length > 0) {
    await db
      .delete(bookPlacements)
      .where(inArray(bookPlacements.BookPlacementID, deleteList));
  }

  if (sortUpdates.length > 0) {
    await Promise.all(
      sortUpdates.map((u) =>
        db
          .update(bookPlacements)
          .set({
            SortOrder: u.SortOrder,
            ModifiedBy: params.actorUserID,
            ModifiedDateTime: now,
          })
          .where(eq(bookPlacements.BookPlacementID, u.BookPlacementID)),
      ),
    );
  }

  if (inserts.length > 0) {
    await db.insert(bookPlacements).values(
      inserts.map((row) => ({
        BookPlacementID: row.BookPlacementID,
        BookID: row.BookID,
        LibraryID: params.libraryID,
        ShelfID: row.ShelfID,
        SortOrder: row.SortOrder,
        CreatedBy: params.actorUserID,
        CreatedDateTime: now,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: now,
      })),
    );
  }

  if (homeShelfByBook.size > 0) {
    await Promise.all(
      [...homeShelfByBook.entries()].map(([bookID, shelfID]) =>
        db
          .update(books)
          .set({
            ShelfID: shelfID,
            ModifiedBy: params.actorUserID,
            ModifiedDateTime: now,
          })
          .where(eq(books.BookID, bookID)),
      ),
    );
  }
}

export async function ensurePlacementOnCreate(params: {
  bookID: string;
  libraryID: string;
  shelfID: string | null;
  actorUserID: string;
}) {
  const now = new Date().toISOString();
  await db.insert(bookPlacements).values({
    BookPlacementID: randomUUID(),
    BookID: params.bookID,
    LibraryID: params.libraryID,
    ShelfID: params.shelfID,
    SortOrder: 0,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  });
}

/** First shelf of the library's default scheme (creates defaults if needed). */
export async function resolveDefaultShelfID(
  libraryID: string,
  actorUserID: string,
): Promise<string | null> {
  const { ensureDefaultScheme, listSchemeShelves } = await import(
    "@/lib/schemes"
  );
  const scheme = await ensureDefaultScheme(libraryID, actorUserID);
  const rows = await listSchemeShelves(scheme.ShelfSchemeID);
  return rows[0]?.ShelfID ?? null;
}

/**
 * Put a queue-only book onto a shelf after leaving a queue.
 * Prefer an explicit shelf; otherwise keep any existing shelved placement;
 * otherwise use the default shelf of the owner's default library.
 */
export async function ensureShelvedOnDefaultLibrary(params: {
  bookID: string;
  actorUserID: string;
  preferredShelfID?: string | null;
}): Promise<void> {
  const book = await getOwnedBookRow(params.actorUserID, params.bookID);
  if (!book) return;

  const preferred = (params.preferredShelfID ?? "").trim();
  if (preferred) {
    const ownedShelf = await getOwnedShelfForUser(
      params.actorUserID,
      preferred,
    );
    if (ownedShelf) {
      await upsertBookPlacement({
        actorUserID: params.actorUserID,
        bookID: params.bookID,
        libraryID: ownedShelf.scheme.LibraryID,
        shelfID: ownedShelf.shelf.ShelfID,
      });
      return;
    }
  }

  if (book.ShelfID) return;

  const placements = await listPlacementsForBook(params.bookID);
  if (placements.some((p) => p.ShelfID)) return;

  const { ensureDefaultLibrary } = await import("@/lib/libraries");
  const defaultLib = await ensureDefaultLibrary(params.actorUserID);
  const shelfID = await resolveDefaultShelfID(
    defaultLib.LibraryID,
    params.actorUserID,
  );
  if (!shelfID) return;

  await upsertBookPlacement({
    actorUserID: params.actorUserID,
    bookID: params.bookID,
    libraryID: defaultLib.LibraryID,
    shelfID,
  });
}

/** Keep a single null-shelf row so queue-only books stay out of shelves. */
async function ensureUnshelvedPlacement(params: {
  bookID: string;
  libraryID: string;
  actorUserID: string;
}) {
  const now = new Date().toISOString();
  const rows = await db
    .select()
    .from(bookPlacements)
    .where(
      and(
        eq(bookPlacements.BookID, params.bookID),
        eq(bookPlacements.LibraryID, params.libraryID),
      ),
    );
  for (const row of rows) {
    await db
      .delete(bookPlacements)
      .where(eq(bookPlacements.BookPlacementID, row.BookPlacementID));
  }
  await db.insert(bookPlacements).values({
    BookPlacementID: randomUUID(),
    BookID: params.bookID,
    LibraryID: params.libraryID,
    ShelfID: null,
    SortOrder: 0,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  });
}

/**
 * Place a newly created book across owner libraries / schemes.
 * Multiple shelves per library are allowed (one per layout).
 * Libraries with no explicit shelves get the default scheme's first shelf,
 * unless the caller asked for queue-only / unshelved placement.
 */
export async function placeBookAcrossOwnerLibraries(params: {
  bookID: string;
  actorUserID: string;
  homeLibraryID: string;
  homeShelfID: string | null;
  placements?: Array<{
    libraryID: string;
    shelfID?: string | null;
    schemeID?: string | null;
  }>;
}) {
  const { listOwnerLibraries } = await import("@/lib/libraries");
  const { listSchemeShelves } = await import("@/lib/schemes");
  const ownerLibs = await listOwnerLibraries(params.actorUserID);
  const placementList = params.placements ?? [];

  async function resolveShelf(p: {
    libraryID: string;
    shelfID?: string | null;
    schemeID?: string | null;
  }): Promise<string | null> {
    // Explicit null/"" means unshelved — never fall back to the scheme's first shelf.
    if (p.shelfID !== undefined) {
      const trimmed = (p.shelfID ?? "").trim();
      return trimmed || null;
    }
    const schemeID = (p.schemeID ?? "").trim();
    if (schemeID) {
      const rows = await listSchemeShelves(schemeID);
      return rows[0]?.ShelfID ?? null;
    }
    return null;
  }

  const byLibrary = new Map<string, string[]>();
  const unshelvedLibraries = new Set<string>();

  for (const p of placementList) {
    const shelf = await resolveShelf(p);
    if (!shelf) {
      unshelvedLibraries.add(p.libraryID);
      if (!byLibrary.has(p.libraryID)) byLibrary.set(p.libraryID, []);
      continue;
    }
    unshelvedLibraries.delete(p.libraryID);
    const list = byLibrary.get(p.libraryID) ?? [];
    if (!list.includes(shelf)) list.push(shelf);
    byLibrary.set(p.libraryID, list);
  }

  if (params.homeShelfID) {
    unshelvedLibraries.delete(params.homeLibraryID);
    if (!byLibrary.get(params.homeLibraryID)?.includes(params.homeShelfID)) {
      const home = byLibrary.get(params.homeLibraryID) ?? [];
      home.unshift(params.homeShelfID);
      byLibrary.set(params.homeLibraryID, home);
    }
  } else if (placementList.some((p) => p.libraryID === params.homeLibraryID)) {
    // Home listed with no shelf → queue / list only (do not invent a shelf).
    unshelvedLibraries.add(params.homeLibraryID);
    if (!byLibrary.has(params.homeLibraryID)) {
      byLibrary.set(params.homeLibraryID, []);
    }
  }

  let primaryHomeShelf: string | null = params.homeShelfID;
  const homeIsUnshelved = unshelvedLibraries.has(params.homeLibraryID);

  for (const lib of ownerLibs) {
    let shelfIDs = byLibrary.get(lib.LibraryID) ?? [];
    const wantUnshelved =
      unshelvedLibraries.has(lib.LibraryID) ||
      (byLibrary.has(lib.LibraryID) && shelfIDs.length === 0);

    if (shelfIDs.length === 0) {
      if (wantUnshelved) {
        await ensureUnshelvedPlacement({
          bookID: params.bookID,
          libraryID: lib.LibraryID,
          actorUserID: params.actorUserID,
        });
        continue;
      }
      // Unmentioned library: mirror onto its default shelf only when home is shelved.
      if (!byLibrary.has(lib.LibraryID) && homeIsUnshelved) {
        continue;
      }
      const fallback = await resolveDefaultShelfID(
        lib.LibraryID,
        params.actorUserID,
      );
      shelfIDs = fallback ? [fallback] : [];
    }

    // Deduplicate while preserving order
    const seen = new Set<string>();
    for (const shelfID of shelfIDs) {
      if (seen.has(shelfID)) continue;
      seen.add(shelfID);
      await upsertShelfPlacement({
        actorUserID: params.actorUserID,
        bookID: params.bookID,
        libraryID: lib.LibraryID,
        shelfID,
      });
      if (lib.LibraryID === params.homeLibraryID && !primaryHomeShelf) {
        primaryHomeShelf = shelfID;
      }
    }
  }

  const now = new Date().toISOString();
  if (primaryHomeShelf && !unshelvedLibraries.has(params.homeLibraryID)) {
    await db
      .update(books)
      .set({
        ShelfID: primaryHomeShelf,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(books.BookID, params.bookID));
  } else if (unshelvedLibraries.has(params.homeLibraryID)) {
    await db
      .update(books)
      .set({
        ShelfID: null,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(books.BookID, params.bookID));
  }
}

/** Insert/update a placement for a specific shelf without wiping other schemes. */
export async function upsertShelfPlacement(params: {
  actorUserID: string;
  bookID: string;
  libraryID: string;
  shelfID: string;
}): Promise<void> {
  const book = await getOwnedBookRow(params.actorUserID, params.bookID);
  if (!book) throw new Error("not_found");

  const lib = await getOwnedLibrary(params.actorUserID, params.libraryID);
  if (!lib) throw new Error("invalid_library");

  const ownedShelf = await getOwnedShelfForUser(
    params.actorUserID,
    params.shelfID,
  );
  if (!ownedShelf || ownedShelf.scheme.LibraryID !== params.libraryID) {
    throw new Error("invalid_shelf");
  }

  const now = new Date().toISOString();
  const existing = await db
    .select()
    .from(bookPlacements)
    .where(
      and(
        eq(bookPlacements.BookID, params.bookID),
        eq(bookPlacements.ShelfID, params.shelfID),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  if (existing) {
    await db
      .update(bookPlacements)
      .set({
        LibraryID: params.libraryID,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(bookPlacements.BookPlacementID, existing.BookPlacementID));
    return;
  }

  const top = await db
    .select({ max: max(bookPlacements.SortOrder) })
    .from(bookPlacements)
    .where(
      and(
        eq(bookPlacements.LibraryID, params.libraryID),
        eq(bookPlacements.ShelfID, params.shelfID),
      ),
    )
    .then((rows) => rows[0]?.max);

  await db.insert(bookPlacements).values({
    BookPlacementID: randomUUID(),
    BookID: params.bookID,
    LibraryID: params.libraryID,
    ShelfID: params.shelfID,
    SortOrder: (top ?? -1) + 1,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  });
}
