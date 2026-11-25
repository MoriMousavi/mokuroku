import { randomUUID } from "node:crypto";
import { and, asc, eq, max } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookPlacements,
  books,
  libraries,
  shelves,
} from "@/lib/db/schema";
import { getOwnedLibrary } from "@/lib/libraries";
import { getOwnedShelfForUser } from "@/lib/schemes";

export type BookPlacementView = {
  BookPlacementID: string;
  LibraryID: string;
  LibraryName: string;
  ShelfID: string | null;
  ShelfName: string | null;
  ShelfSchemeID: string | null;
};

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
  const existing = await db
    .select()
    .from(bookPlacements)
    .where(
      and(
        eq(bookPlacements.BookID, params.bookID),
        eq(bookPlacements.LibraryID, params.libraryID),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  let sortOrder = existing?.SortOrder ?? 0;
  if (nextShelfID && (!existing || existing.ShelfID !== nextShelfID)) {
    const top = await db
      .select({ max: max(bookPlacements.SortOrder) })
      .from(bookPlacements)
      .where(
        and(
          eq(bookPlacements.LibraryID, params.libraryID),
          eq(bookPlacements.ShelfID, nextShelfID),
        ),
      )
      .then((rows) => rows[0]?.max);
    sortOrder = (top ?? -1) + 1;
  }

  if (existing) {
    await db
      .update(bookPlacements)
      .set({
        ShelfID: nextShelfID,
        SortOrder: sortOrder,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(bookPlacements.BookPlacementID, existing.BookPlacementID));
  } else {
    await db.insert(bookPlacements).values({
      BookPlacementID: randomUUID(),
      BookID: params.bookID,
      LibraryID: params.libraryID,
      ShelfID: nextShelfID,
      SortOrder: sortOrder,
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

  await db
    .delete(bookPlacements)
    .where(
      and(
        eq(bookPlacements.BookID, params.bookID),
        eq(bookPlacements.LibraryID, params.libraryID),
      ),
    );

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

export async function listShelfBooksForLibrary(libraryID: string) {
  const placed = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      CoverPath: books.CoverPath,
      ShelfID: bookPlacements.ShelfID,
      SortOrder: bookPlacements.SortOrder,
    })
    .from(bookPlacements)
    .innerJoin(books, eq(books.BookID, bookPlacements.BookID))
    .where(
      and(eq(bookPlacements.LibraryID, libraryID), eq(books.IsActive, true)),
    )
    .orderBy(asc(bookPlacements.SortOrder), asc(books.Title));

  if (placed.length > 0) {
    return placed.map((r) => ({
      BookID: r.BookID,
      Title: r.Title,
      Author: r.Author,
      CoverPath: r.CoverPath ?? null,
      ShelfID: r.ShelfID ?? null,
      SortOrder: r.SortOrder ?? 0,
    }));
  }

  const legacy = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      CoverPath: books.CoverPath,
      ShelfID: books.ShelfID,
    })
    .from(books)
    .where(and(eq(books.LibraryID, libraryID), eq(books.IsActive, true)))
    .orderBy(asc(books.Title));

  return legacy.map((r, index) => ({
    BookID: r.BookID,
    Title: r.Title,
    Author: r.Author,
    CoverPath: r.CoverPath ?? null,
    ShelfID: r.ShelfID ?? null,
    SortOrder: index,
  }));
}

/** Persist shelf membership + order for one or more shelves in a library. */
export async function applyShelfBookOrders(params: {
  libraryID: string;
  actorUserID: string;
  shelves: Array<{ shelfID: string; order: string[] }>;
}): Promise<void> {
  const lib = await getOwnedLibrary(params.actorUserID, params.libraryID);
  if (!lib) throw new Error("not_found");

  const now = new Date().toISOString();

  for (const shelf of params.shelves) {
    const ownedShelf = await getOwnedShelfForUser(
      params.actorUserID,
      shelf.shelfID,
    );
    if (!ownedShelf || ownedShelf.scheme.LibraryID !== params.libraryID) {
      throw new Error("invalid_shelf");
    }

    for (let i = 0; i < shelf.order.length; i++) {
      const bookID = shelf.order[i]!;
      const book = await getOwnedBookRow(params.actorUserID, bookID);
      if (!book) continue;

      const existing = await db
        .select()
        .from(bookPlacements)
        .where(
          and(
            eq(bookPlacements.BookID, bookID),
            eq(bookPlacements.LibraryID, params.libraryID),
          ),
        )
        .limit(1)
        .then((rows) => rows[0]);

      if (existing) {
        await db
          .update(bookPlacements)
          .set({
            ShelfID: shelf.shelfID,
            SortOrder: i,
            ModifiedBy: params.actorUserID,
            ModifiedDateTime: now,
          })
          .where(eq(bookPlacements.BookPlacementID, existing.BookPlacementID));
      } else {
        await db.insert(bookPlacements).values({
          BookPlacementID: randomUUID(),
          BookID: bookID,
          LibraryID: params.libraryID,
          ShelfID: shelf.shelfID,
          SortOrder: i,
          CreatedBy: params.actorUserID,
          CreatedDateTime: now,
          ModifiedBy: params.actorUserID,
          ModifiedDateTime: now,
        });
      }

      if (book.LibraryID === params.libraryID) {
        await db
          .update(books)
          .set({
            ShelfID: shelf.shelfID,
            ModifiedBy: params.actorUserID,
            ModifiedDateTime: now,
          })
          .where(eq(books.BookID, bookID));
      }
    }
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
 * Place a newly created book on every owner library.
 * Explicit shelfIDs win; otherwise default scheme + first/default shelf.
 */
export async function placeBookAcrossOwnerLibraries(params: {
  bookID: string;
  actorUserID: string;
  homeLibraryID: string;
  homeShelfID: string | null;
  placements?: Array<{ libraryID: string; shelfID?: string | null }>;
}) {
  const { listOwnerLibraries } = await import("@/lib/libraries");
  const ownerLibs = await listOwnerLibraries(params.actorUserID);
  const overrides = new Map(
    (params.placements ?? []).map((p) => [p.libraryID, p.shelfID]),
  );

  for (const lib of ownerLibs) {
    const hasOverride = overrides.has(lib.LibraryID);
    let shelfID: string | null;
    if (lib.LibraryID === params.homeLibraryID && !hasOverride) {
      shelfID =
        params.homeShelfID ??
        (await resolveDefaultShelfID(lib.LibraryID, params.actorUserID));
    } else if (hasOverride) {
      const raw = overrides.get(lib.LibraryID);
      shelfID =
        raw === undefined || raw === null || raw === ""
          ? await resolveDefaultShelfID(lib.LibraryID, params.actorUserID)
          : raw;
    } else {
      shelfID = await resolveDefaultShelfID(
        lib.LibraryID,
        params.actorUserID,
      );
    }

    await upsertBookPlacement({
      actorUserID: params.actorUserID,
      bookID: params.bookID,
      libraryID: lib.LibraryID,
      shelfID,
    });
  }
}
