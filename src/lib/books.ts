import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, like, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  books,
  libraries,
  type Book,
  type BookReadingStatus,
} from "@/lib/db/schema";
import { listSchemeShelves } from "@/lib/schemes";

const SAMPLE_BOOKS: Array<{
  Title: string;
  Author: string;
  ReadingStatus?: BookReadingStatus;
  InQueue?: boolean;
}> = [
  {
    Title: "قلعه حیوانات",
    Author: "جورج اورول",
    ReadingStatus: "read",
  },
  {
    Title: "حیوان انسان",
    Author: "یووال نوح هراری",
    ReadingStatus: "reading",
    InQueue: true,
  },
  {
    Title: "حیوان شناسی",
    Author: "جمعی از نویسندگان",
  },
  { Title: "داستان دو شهر", Author: "چارلز دیکنز" },
  {
    Title: "بوف کور",
    Author: "صادق هدایت",
    ReadingStatus: "unread",
    InQueue: true,
  },
  { Title: "شازده کوچولو", Author: "آنتوان دو سنت‌اگزوپری", ReadingStatus: "read" },
  { Title: "سال‌های ابری", Author: "علی حیوانی" },
  {
    Title: "کیمیاگر",
    Author: "پائولو کوئیلو",
    ReadingStatus: "unread",
    InQueue: true,
  },
];

/** Seed demo titles once per library so search/queue have content. */
export async function ensureSampleBooks(
  libraryID: string,
  actorUserID: string,
  preferredShelfIDs: string[] = [],
): Promise<void> {
  const existing = await db
    .select({ BookID: books.BookID })
    .from(books)
    .where(and(eq(books.LibraryID, libraryID), eq(books.IsActive, true)))
    .limit(1)
    .then((rows) => rows[0]);
  if (existing) return;

  const now = new Date().toISOString();
  let queueRank = 0;
  await db.insert(books).values(
    SAMPLE_BOOKS.map((b, index) => {
      const shelfID =
        preferredShelfIDs.length > 0
          ? preferredShelfIDs[index % preferredShelfIDs.length]!
          : null;
      const inQueue = !!b.InQueue;
      const row = {
        BookID: randomUUID(),
        LibraryID: libraryID,
        Title: b.Title,
        Author: b.Author,
        ShelfID: shelfID,
        ReadingStatus: b.ReadingStatus ?? "unread",
        QueuePriority: inQueue ? queueRank++ : null,
        IsActive: true,
        CreatedBy: actorUserID,
        CreatedDateTime: now,
        ModifiedBy: actorUserID,
        ModifiedDateTime: now,
      };
      return row;
    }),
  );
}

export type BookSearchHit = {
  BookID: string;
  Title: string;
  Author: string;
  LibraryID: string;
  LibraryName: string;
  ReadingStatus: string;
  MatchOn: "title" | "author" | "both";
};

function escapeLike(value: string) {
  return value.replace(/[%_\\]/g, (ch) => `\\${ch}`);
}

export async function searchBooks(params: {
  ownerUserID: string;
  query: string;
  libraryID?: string;
  allLibraries?: boolean;
  limit?: number;
}): Promise<BookSearchHit[]> {
  const q = params.query.trim();
  if (q.length < 1) return [];

  const ownedLibs = await db
    .select({
      LibraryID: libraries.LibraryID,
      Name: libraries.Name,
    })
    .from(libraries)
    .where(
      and(
        eq(libraries.OwnerUserID, params.ownerUserID),
        eq(libraries.IsActive, true),
      ),
    );

  if (ownedLibs.length === 0) return [];

  let scope = ownedLibs;
  if (!params.allLibraries) {
    if (!params.libraryID) return [];
    scope = ownedLibs.filter((l) => l.LibraryID === params.libraryID);
    if (scope.length === 0) return [];
  }

  for (const lib of scope) {
    await ensureSampleBooks(lib.LibraryID, params.ownerUserID);
  }

  const libIds = scope.map((l) => l.LibraryID);
  const nameById = new Map(scope.map((l) => [l.LibraryID, l.Name]));
  const pattern = `%${escapeLike(q)}%`;
  const limit = Math.min(30, Math.max(1, params.limit ?? 12));

  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      LibraryID: books.LibraryID,
      ReadingStatus: books.ReadingStatus,
    })
    .from(books)
    .where(
      and(
        eq(books.IsActive, true),
        inArray(books.LibraryID, libIds),
        or(like(books.Title, pattern), like(books.Author, pattern)),
      ),
    )
    .orderBy(asc(books.Title))
    .limit(limit);

  const qLower = q.toLocaleLowerCase("fa");
  return rows.map((row) => {
    const titleHit = row.Title.toLocaleLowerCase("fa").includes(qLower);
    const authorHit = row.Author.toLocaleLowerCase("fa").includes(qLower);
    const matchOn: BookSearchHit["MatchOn"] =
      titleHit && authorHit ? "both" : authorHit ? "author" : "title";
    return {
      BookID: row.BookID,
      Title: row.Title,
      Author: row.Author,
      LibraryID: row.LibraryID,
      LibraryName: nameById.get(row.LibraryID) ?? "",
      ReadingStatus: row.ReadingStatus ?? "unread",
      MatchOn: matchOn,
    };
  });
}

export async function countBooksByShelfIDs(
  shelfIDs: string[],
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const id of shelfIDs) out[id] = 0;
  if (shelfIDs.length === 0) return out;

  const rows = await db
    .select({
      ShelfID: books.ShelfID,
      Count: sql<number>`count(*)`,
    })
    .from(books)
    .where(
      and(
        eq(books.IsActive, true),
        inArray(books.ShelfID, shelfIDs),
      ),
    )
    .groupBy(books.ShelfID);

  for (const row of rows) {
    if (row.ShelfID) out[row.ShelfID] = Number(row.Count) || 0;
  }
  return out;
}

export type QueueBook = {
  BookID: string;
  Title: string;
  Author: string;
  ReadingStatus: string;
  QueuePriority: number;
};

export type CatalogBook = {
  BookID: string;
  Title: string;
  Author: string;
  ReadingStatus: string;
  QueuePriority: number | null;
  ShelfID: string | null;
};

export async function listLibraryBooks(
  libraryID: string,
): Promise<CatalogBook[]> {
  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      ReadingStatus: books.ReadingStatus,
      QueuePriority: books.QueuePriority,
      ShelfID: books.ShelfID,
    })
    .from(books)
    .where(and(eq(books.LibraryID, libraryID), eq(books.IsActive, true)))
    .orderBy(asc(books.Title));

  return rows.map((r) => ({
    BookID: r.BookID,
    Title: r.Title,
    Author: r.Author,
    ReadingStatus: r.ReadingStatus ?? "unread",
    QueuePriority: r.QueuePriority,
    ShelfID: r.ShelfID,
  }));
}

export async function listReadingQueue(
  libraryID: string,
): Promise<QueueBook[]> {
  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      ReadingStatus: books.ReadingStatus,
      QueuePriority: books.QueuePriority,
    })
    .from(books)
    .where(
      and(
        eq(books.LibraryID, libraryID),
        eq(books.IsActive, true),
        isNotNull(books.QueuePriority),
      ),
    )
    .orderBy(asc(books.QueuePriority), asc(books.Title));

  return rows
    .filter((r) => r.QueuePriority !== null)
    .map((r) => ({
      BookID: r.BookID,
      Title: r.Title,
      Author: r.Author,
      ReadingStatus: r.ReadingStatus ?? "unread",
      QueuePriority: r.QueuePriority as number,
    }));
}

export async function getOwnedBookForUser(
  ownerUserID: string,
  bookID: string,
): Promise<Book | null> {
  const row = await db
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
    .then((rows) => rows[0]);
  return row?.book ?? null;
}

export async function updateBookReading(params: {
  bookID: string;
  actorUserID: string;
  readingStatus?: BookReadingStatus;
  queue?: "add" | "remove" | "up" | "down";
}): Promise<Book> {
  const book = await getOwnedBookForUser(params.actorUserID, params.bookID);
  if (!book) throw new Error("not_found");

  const now = new Date().toISOString();
  let readingStatus = book.ReadingStatus ?? "unread";
  let queuePriority = book.QueuePriority;

  if (params.readingStatus) {
    readingStatus = params.readingStatus;
  }

  if (params.queue === "remove") {
    queuePriority = null;
  } else if (params.queue === "add") {
    if (queuePriority === null || queuePriority === undefined) {
      const max = await db
        .select({
          max: sql<number>`coalesce(max(${books.QueuePriority}), -1)`,
        })
        .from(books)
        .where(
          and(
            eq(books.LibraryID, book.LibraryID),
            eq(books.IsActive, true),
            isNotNull(books.QueuePriority),
          ),
        )
        .then((rows) => Number(rows[0]?.max ?? -1));
      queuePriority = max + 1;
      if (readingStatus === "unread") readingStatus = "reading";
    }
  } else if (params.queue === "up" || params.queue === "down") {
    const queue = await listReadingQueue(book.LibraryID);
    const index = queue.findIndex((b) => b.BookID === book.BookID);
    if (index >= 0) {
      const swapWith = params.queue === "up" ? index - 1 : index + 1;
      if (swapWith >= 0 && swapWith < queue.length) {
        const a = queue[index]!;
        const b = queue[swapWith]!;
        await db
          .update(books)
          .set({
            QueuePriority: b.QueuePriority,
            ModifiedBy: params.actorUserID,
            ModifiedDateTime: now,
          })
          .where(eq(books.BookID, a.BookID));
        await db
          .update(books)
          .set({
            QueuePriority: a.QueuePriority,
            ModifiedBy: params.actorUserID,
            ModifiedDateTime: now,
          })
          .where(eq(books.BookID, b.BookID));
        const refreshed = await getOwnedBookForUser(
          params.actorUserID,
          params.bookID,
        );
        if (!refreshed) throw new Error("not_found");
        return refreshed;
      }
    }
  }

  await db
    .update(books)
    .set({
      ReadingStatus: readingStatus,
      QueuePriority: queuePriority,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, params.bookID));

  return {
    ...book,
    ReadingStatus: readingStatus,
    QueuePriority: queuePriority,
  };
}

export async function ensureLibraryCatalog(
  libraryID: string,
  actorUserID: string,
  schemeID?: string,
) {
  let shelfIDs: string[] = [];
  if (schemeID) {
    const rows = await listSchemeShelves(schemeID);
    shelfIDs = rows.map((s) => s.ShelfID);
  }
  await ensureSampleBooks(libraryID, actorUserID, shelfIDs);

  if (shelfIDs.length === 0) return;
  const unassigned = await db
    .select({ BookID: books.BookID })
    .from(books)
    .where(
      and(
        eq(books.LibraryID, libraryID),
        eq(books.IsActive, true),
        sql`${books.ShelfID} is null`,
      ),
    );
  if (unassigned.length === 0) return;
  const now = new Date().toISOString();
  for (let i = 0; i < unassigned.length; i++) {
    await db
      .update(books)
      .set({
        ShelfID: shelfIDs[i % shelfIDs.length]!,
        ModifiedBy: actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(books.BookID, unassigned[i]!.BookID));
  }
}
