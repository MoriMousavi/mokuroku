import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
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

  if (existing) {
    await db
      .update(bookPlacements)
      .set({
        ShelfID: nextShelfID,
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
    })
    .from(bookPlacements)
    .innerJoin(books, eq(books.BookID, bookPlacements.BookID))
    .where(
      and(eq(bookPlacements.LibraryID, libraryID), eq(books.IsActive, true)),
    )
    .orderBy(asc(books.Title));

  if (placed.length > 0) {
    return placed.map((r) => ({
      BookID: r.BookID,
      Title: r.Title,
      Author: r.Author,
      CoverPath: r.CoverPath ?? null,
      ShelfID: r.ShelfID ?? null,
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

  return legacy.map((r) => ({
    BookID: r.BookID,
    Title: r.Title,
    Author: r.Author,
    CoverPath: r.CoverPath ?? null,
    ShelfID: r.ShelfID ?? null,
  }));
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
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  });
}
