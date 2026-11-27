import { randomUUID } from "node:crypto";
import { and, asc, eq, max } from "drizzle-orm";
import { getOwnedLibrary } from "@/lib/libraries";
import { db } from "@/lib/db";
import {
  bookListItems,
  bookLists,
  books,
  type BookList,
} from "@/lib/db/schema";

export async function listBookLists(
  ownerUserID: string,
  libraryID: string,
): Promise<BookList[]> {
  const lib = await getOwnedLibrary(ownerUserID, libraryID);
  if (!lib) throw new Error("not_found");
  // Reading/purchase "lists" are the queues on /reading — not BookList rows.
  return db
    .select()
    .from(bookLists)
    .where(
      and(eq(bookLists.LibraryID, libraryID), eq(bookLists.IsActive, true)),
    )
    .orderBy(asc(bookLists.SortOrder), asc(bookLists.CreatedDateTime));
}

export async function createBookList(params: {
  ownerUserID: string;
  libraryID: string;
  name: string;
  listKind?: string;
}): Promise<BookList> {
  const lib = await getOwnedLibrary(params.ownerUserID, params.libraryID);
  if (!lib) throw new Error("not_found");
  const name = params.name.trim();
  if (!name) throw new Error("name_required");
  const now = new Date().toISOString();
  const nextSort =
    (await db
      .select({ max: max(bookLists.SortOrder) })
      .from(bookLists)
      .where(eq(bookLists.LibraryID, params.libraryID))
      .then((rows) => Number(rows[0]?.max ?? -1))) + 1;
  const row: BookList = {
    BookListID: randomUUID(),
    LibraryID: params.libraryID,
    Name: name,
    ListKind: params.listKind?.trim() || "custom",
    SortOrder: nextSort,
    IsActive: true,
    CreatedBy: params.ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db.insert(bookLists).values(row);
  return row;
}

export async function addBookToList(params: {
  ownerUserID: string;
  listID: string;
  bookID: string;
  note?: string;
}) {
  const list = await db
    .select()
    .from(bookLists)
    .where(
      and(eq(bookLists.BookListID, params.listID), eq(bookLists.IsActive, true)),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (!list) throw new Error("not_found");
  const lib = await getOwnedLibrary(params.ownerUserID, list.LibraryID);
  if (!lib) throw new Error("not_found");

  const book = await db
    .select({ BookID: books.BookID, LibraryID: books.LibraryID })
    .from(books)
    .where(and(eq(books.BookID, params.bookID), eq(books.IsActive, true)))
    .limit(1)
    .then((rows) => rows[0]);
  if (!book || book.LibraryID !== list.LibraryID) {
    throw new Error("invalid_book");
  }

  const existing = await db
    .select({ BookListItemID: bookListItems.BookListItemID })
    .from(bookListItems)
    .where(
      and(
        eq(bookListItems.BookListID, params.listID),
        eq(bookListItems.BookID, params.bookID),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (existing) return existing;

  const sort =
    (await db
      .select({ max: max(bookListItems.SortOrder) })
      .from(bookListItems)
      .where(eq(bookListItems.BookListID, params.listID))
      .then((rows) => Number(rows[0]?.max ?? -1))) + 1;

  const now = new Date().toISOString();
  const item = {
    BookListItemID: randomUUID(),
    BookListID: params.listID,
    BookID: params.bookID,
    Note: (params.note ?? "").trim(),
    SortOrder: sort,
    CreatedBy: params.ownerUserID,
    CreatedDateTime: now,
  };
  await db.insert(bookListItems).values(item);
  return item;
}

export async function listItemsInList(params: {
  ownerUserID: string;
  listID: string;
}) {
  const list = await db
    .select()
    .from(bookLists)
    .where(
      and(eq(bookLists.BookListID, params.listID), eq(bookLists.IsActive, true)),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (!list) throw new Error("not_found");
  const lib = await getOwnedLibrary(params.ownerUserID, list.LibraryID);
  if (!lib) throw new Error("not_found");

  return db
    .select({
      BookListItemID: bookListItems.BookListItemID,
      Note: bookListItems.Note,
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
    })
    .from(bookListItems)
    .innerJoin(books, eq(books.BookID, bookListItems.BookID))
    .where(
      and(
        eq(bookListItems.BookListID, params.listID),
        eq(books.IsActive, true),
      ),
    )
    .orderBy(asc(bookListItems.SortOrder), asc(books.Title));
}

export async function reorderBookLists(params: {
  ownerUserID: string;
  libraryID: string;
  order: string[];
}) {
  const lib = await getOwnedLibrary(params.ownerUserID, params.libraryID);
  if (!lib) throw new Error("not_found");
  const now = new Date().toISOString();
  for (let i = 0; i < params.order.length; i++) {
    await db
      .update(bookLists)
      .set({
        SortOrder: i,
        ModifiedBy: params.ownerUserID,
        ModifiedDateTime: now,
      })
      .where(
        and(
          eq(bookLists.BookListID, params.order[i]!),
          eq(bookLists.LibraryID, params.libraryID),
        ),
      );
  }
}
