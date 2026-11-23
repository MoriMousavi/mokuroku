import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, like, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, libraries, type Book } from "@/lib/db/schema";

const SAMPLE_BOOKS: Array<{ Title: string; Author: string }> = [
  { Title: "قلعه حیوانات", Author: "جورج اورول" },
  { Title: "حیوان انسان", Author: "یووال نوح هراری" },
  { Title: "حیوان شناسی", Author: "جمعی از نویسندگان" },
  { Title: "داستان دو شهر", Author: "چارلز دیکنز" },
  { Title: "بوف کور", Author: "صادق هدایت" },
  { Title: "شازده کوچولو", Author: "آنتوان دو سنت‌اگزوپری" },
  { Title: "سال‌های ابری", Author: "علی حیوانی" },
  { Title: "کیمیاگر", Author: "پائولو کوئیلو" },
];

/** Seed demo titles once per library so search has something to match. */
export async function ensureSampleBooks(
  libraryID: string,
  actorUserID: string,
): Promise<void> {
  const existing = await db
    .select({ BookID: books.BookID })
    .from(books)
    .where(and(eq(books.LibraryID, libraryID), eq(books.IsActive, true)))
    .limit(1)
    .then((rows) => rows[0]);
  if (existing) return;

  const now = new Date().toISOString();
  await db.insert(books).values(
    SAMPLE_BOOKS.map((b) => ({
      BookID: randomUUID(),
      LibraryID: libraryID,
      Title: b.Title,
      Author: b.Author,
      ShelfID: null,
      IsActive: true,
      CreatedBy: actorUserID,
      CreatedDateTime: now,
      ModifiedBy: actorUserID,
      ModifiedDateTime: now,
    })),
  );
}

export type BookSearchHit = {
  BookID: string;
  Title: string;
  Author: string;
  LibraryID: string;
  LibraryName: string;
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
    })
    .from(books)
    .where(
      and(
        eq(books.IsActive, true),
        inArray(books.LibraryID, libIds),
        or(
          like(books.Title, pattern),
          like(books.Author, pattern),
        ),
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
      MatchOn: matchOn,
    };
  });
}

export async function listLibraryBooks(
  libraryID: string,
): Promise<Book[]> {
  return db
    .select()
    .from(books)
    .where(and(eq(books.LibraryID, libraryID), eq(books.IsActive, true)))
    .orderBy(asc(books.Title));
}
