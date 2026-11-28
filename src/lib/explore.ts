import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, libraries, users } from "@/lib/db/schema";

export type PublicLibraryCard = {
  LibraryID: string;
  Name: string;
  AccessLevel: string;
  OwnerUserID: string;
  OwnerDisplayName: string;
  OwnerReputation: number;
  BookCount: number;
};

export async function listPublicLibraries(): Promise<PublicLibraryCard[]> {
  const rows = await db
    .select({
      LibraryID: libraries.LibraryID,
      Name: libraries.Name,
      AccessLevel: libraries.AccessLevel,
      OwnerUserID: libraries.OwnerUserID,
      OwnerDisplayName: users.DisplayName,
      OwnerReputation: users.ReputationScore,
      BookCount: sql<number>`(
        select count(*) from "Books" b
        where b."LibraryID" = ${libraries.LibraryID}
          and b."IsActive" = true
      )`,
    })
    .from(libraries)
    .innerJoin(users, eq(users.UserID, libraries.OwnerUserID))
    .where(
      and(
        eq(libraries.IsActive, true),
        eq(libraries.AccessLevel, "public"),
        eq(users.IsActive, true),
      ),
    )
    .orderBy(asc(libraries.Name));

  return rows.map((r) => ({
    LibraryID: r.LibraryID,
    Name: r.Name,
    AccessLevel: r.AccessLevel,
    OwnerUserID: r.OwnerUserID,
    OwnerDisplayName: r.OwnerDisplayName,
    OwnerReputation: Number(r.OwnerReputation ?? 100),
    BookCount: Number(r.BookCount ?? 0),
  }));
}

export type PublicBookHit = {
  BookID: string;
  Title: string;
  Author: string;
  Translator: string;
  CoverPath: string | null;
  PlotSummary: string;
  LibraryID: string;
  LibraryName: string;
  OwnerUserID: string;
  OwnerDisplayName: string;
  OwnerReputation: number;
};

export async function searchPublicBooks(params: {
  query: string;
  limit?: number;
}): Promise<PublicBookHit[]> {
  const q = params.query.trim();
  if (q.length < 1) return [];
  const pattern = `%${q.replace(/[%_]/g, "")}%`;
  const limit = Math.min(40, Math.max(1, params.limit ?? 24));

  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      Translator: books.Translator,
      CoverPath: books.CoverPath,
      PlotSummary: books.PlotSummary,
      LibraryID: libraries.LibraryID,
      LibraryName: libraries.Name,
      OwnerUserID: libraries.OwnerUserID,
      OwnerDisplayName: users.DisplayName,
      OwnerReputation: users.ReputationScore,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .innerJoin(users, eq(users.UserID, libraries.OwnerUserID))
    .where(
      and(
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.AccessLevel, "public"),
        eq(users.IsActive, true),
        or(
          ilike(books.Title, pattern),
          ilike(books.Author, pattern),
          ilike(books.Translator, pattern),
        ),
      ),
    )
    .orderBy(asc(books.Title))
    .limit(limit);

  return rows.map((r) => ({
    BookID: r.BookID,
    Title: r.Title,
    Author: r.Author,
    Translator: r.Translator,
    CoverPath: r.CoverPath,
    PlotSummary: r.PlotSummary ?? "",
    LibraryID: r.LibraryID,
    LibraryName: r.LibraryName,
    OwnerUserID: r.OwnerUserID,
    OwnerDisplayName: r.OwnerDisplayName,
    OwnerReputation: Number(r.OwnerReputation ?? 100),
  }));
}

export async function getPublicLibraryDetail(
  libraryID: string,
): Promise<{
  library: PublicLibraryCard;
  books: Array<{
    BookID: string;
    Title: string;
    Author: string;
    CoverPath: string | null;
    PlotSummary: string;
    ReadingStatus: string;
  }>;
} | null> {
  const lib = await db
    .select({
      LibraryID: libraries.LibraryID,
      Name: libraries.Name,
      AccessLevel: libraries.AccessLevel,
      OwnerUserID: libraries.OwnerUserID,
      OwnerDisplayName: users.DisplayName,
      OwnerReputation: users.ReputationScore,
    })
    .from(libraries)
    .innerJoin(users, eq(users.UserID, libraries.OwnerUserID))
    .where(
      and(
        eq(libraries.LibraryID, libraryID),
        eq(libraries.IsActive, true),
        eq(libraries.AccessLevel, "public"),
        eq(users.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (!lib) return null;

  const bookRows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      CoverPath: books.CoverPath,
      PlotSummary: books.PlotSummary,
      ReadingStatus: books.ReadingStatus,
    })
    .from(books)
    .where(and(eq(books.LibraryID, libraryID), eq(books.IsActive, true)))
    .orderBy(asc(books.Title))
    .limit(200);

  return {
    library: {
      LibraryID: lib.LibraryID,
      Name: lib.Name,
      AccessLevel: lib.AccessLevel,
      OwnerUserID: lib.OwnerUserID,
      OwnerDisplayName: lib.OwnerDisplayName,
      OwnerReputation: Number(lib.OwnerReputation ?? 100),
      BookCount: bookRows.length,
    },
    books: bookRows.map((b) => ({
      BookID: b.BookID,
      Title: b.Title,
      Author: b.Author,
      CoverPath: b.CoverPath,
      PlotSummary: b.PlotSummary ?? "",
      ReadingStatus: b.ReadingStatus ?? "unread",
    })),
  };
}
