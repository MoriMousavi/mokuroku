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
  await ensureDefaultBookLists(ownerUserID, libraryID);
  return db
    .select()
    .from(bookLists)
    .where(
      and(eq(bookLists.LibraryID, libraryID), eq(bookLists.IsActive, true)),
    )
    .orderBy(asc(bookLists.CreatedDateTime));
}

const DEFAULT_LISTS: Array<{ name: string; listKind: string }> = [
  { name: "فهرست مطالعه", listKind: "reading" },
  { name: "فهرست خرید", listKind: "purchase" },
];

/** Ensure purchase + reading lists exist for the library. */
export async function ensureDefaultBookLists(
  ownerUserID: string,
  libraryID: string,
): Promise<void> {
  const lib = await getOwnedLibrary(ownerUserID, libraryID);
  if (!lib) return;

  const existing = await db
    .select({
      BookListID: bookLists.BookListID,
      Name: bookLists.Name,
      ListKind: bookLists.ListKind,
    })
    .from(bookLists)
    .where(
      and(eq(bookLists.LibraryID, libraryID), eq(bookLists.IsActive, true)),
    );

  for (const def of DEFAULT_LISTS) {
    const found = existing.find(
      (row) =>
        row.ListKind === def.listKind ||
        row.Name.trim() === def.name ||
        (def.listKind === "reading" &&
          /مطالعه|reading/i.test(row.Name)) ||
        (def.listKind === "purchase" &&
          /خرید|purchase|buy/i.test(row.Name)),
    );
    if (found) continue;
    await createBookList({
      ownerUserID,
      libraryID,
      name: def.name,
      listKind: def.listKind,
    });
  }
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
  const row: BookList = {
    BookListID: randomUUID(),
    LibraryID: params.libraryID,
    Name: name,
    ListKind: params.listKind?.trim() || "custom",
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
