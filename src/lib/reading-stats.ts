import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, libraries, readingRecords } from "@/lib/db/schema";
import {
  JALALI_MONTH_NAMES_FA,
  isoToJalali,
  todayJalali,
} from "@/lib/dates/jalali";

export type ReadingMonthStat = {
  month: number;
  label: string;
  shortLabel: string;
  count: number;
};

export type ReadingYearStat = {
  year: number;
  count: number;
};

/** One finished book slot on a Jalali-year shelf (spine/list visual). */
export type ReadingYearShelfBook = {
  BookID: string;
  Title: string;
  Author: string;
  Publisher?: string;
  ShelfID?: string | null;
  CoverPath?: string | null;
  CoverColor?: string | null;
  UserRating?: number | null;
  MasterpieceTier?: string | null;
  PublisherPhotoPath?: string | null;
  SortOrder?: number;
  PageCount?: number | null;
  TrimSize?: string;
  VolumeNumber?: string;
  TotalVolumes?: string;
  ReadingStatus?: string;
  ReadingProgressPercent?: number;
  FinishedAt: string;
};

export type ReadingYearShelf = {
  Year: number;
  Count: number;
  Books: ReadingYearShelfBook[];
};

export type AnnualReadingStats = {
  focusYear: number;
  finishedThisYear: number;
  readingNow: number;
  avgRatingThisYear: number | null;
  totalFinished: number;
  undatedFinished: number;
  months: ReadingMonthStat[];
  /** Every Jalali year that has at least one dated finish (newest first). */
  years: ReadingYearStat[];
  /** Shelf groups matching `years` — books finished that year. */
  yearShelves: ReadingYearShelf[];
};

/** One finished reading session used for charts/totals. */
export type ReadingFinishEvent = {
  bookID: string;
  finishedAt: string;
  rating: number | null;
};

export type ReadingStatsBookRow = {
  bookID: string;
  status: string;
  finishedAt: string;
  rating: number | null;
  Title?: string;
  Author?: string;
  Publisher?: string;
  CoverPath?: string | null;
  CoverColor?: string | null;
  MasterpieceTier?: string | null;
  PageCount?: number | null;
  TrimSize?: string;
  VolumeNumber?: string;
  TotalVolumes?: string;
  ReadingProgressPercent?: number | null;
};

const MONTH_SHORT_FA = [
  "فرو",
  "ارد",
  "خرد",
  "تیر",
  "مرد",
  "شهر",
  "مهر",
  "آبا",
  "آذر",
  "دی",
  "بهم",
  "اسف",
] as const;

/**
 * Merge ReadingRecords finishes with legacy book-only finishes.
 * Rereads archive prior finishes as inactive records and clear the book
 * columns — charts must count those history rows or they vanish.
 */
export function collectReadingFinishEvents(
  bookRows: ReadingStatsBookRow[],
  recordRows: Array<{
    bookID: string;
    status: string;
    finishedAt: string;
    rating: number | null;
  }>,
): ReadingFinishEvent[] {
  const bookRating = new Map(
    bookRows.map((b) => [b.bookID, b.rating] as const),
  );
  const events: ReadingFinishEvent[] = [];
  const booksWithReadRecord = new Set<string>();

  for (const row of recordRows) {
    if (row.status !== "read") continue;
    booksWithReadRecord.add(row.bookID);
    const rating =
      row.rating != null && Number.isFinite(row.rating)
        ? row.rating
        : (bookRating.get(row.bookID) ?? null);
    events.push({
      bookID: row.bookID,
      finishedAt: (row.finishedAt ?? "").trim(),
      rating,
    });
  }

  for (const book of bookRows) {
    if (book.status !== "read") continue;
    if (booksWithReadRecord.has(book.bookID)) continue;
    events.push({
      bookID: book.bookID,
      finishedAt: (book.finishedAt ?? "").trim(),
      rating: book.rating,
    });
  }

  return events;
}

function bookMetaMap(bookRows: ReadingStatsBookRow[]) {
  return new Map(bookRows.map((b) => [b.bookID, b] as const));
}

function toShelfBook(
  meta: ReadingStatsBookRow | undefined,
  finish: ReadingFinishEvent,
  sortOrder: number,
  shelfID: string,
): ReadingYearShelfBook {
  return {
    BookID: finish.bookID,
    Title: meta?.Title?.trim() || "بدون عنوان",
    Author: meta?.Author ?? "",
    Publisher: meta?.Publisher ?? "",
    CoverPath: meta?.CoverPath ?? null,
    CoverColor: meta?.CoverColor ?? "",
    UserRating: finish.rating ?? meta?.rating ?? null,
    MasterpieceTier: meta?.MasterpieceTier ?? "",
    PageCount: meta?.PageCount ?? null,
    TrimSize: meta?.TrimSize ?? "",
    VolumeNumber: meta?.VolumeNumber ?? "",
    TotalVolumes: meta?.TotalVolumes ?? "",
    ReadingStatus: "read",
    ReadingProgressPercent: 100,
    ShelfID: shelfID,
    SortOrder: sortOrder,
    FinishedAt: finish.finishedAt,
  };
}

/** Pure aggregator — unit-testable without DB. */
export function buildAnnualReadingStats(input: {
  focusYear: number;
  readingNow: number;
  finishes: ReadingFinishEvent[];
  bookRows?: ReadingStatsBookRow[];
}): AnnualReadingStats {
  const { focusYear: year, readingNow, finishes } = input;
  const metaByID = bookMetaMap(input.bookRows ?? []);
  const monthCounts = Array.from({ length: 12 }, () => 0);
  const yearCounts = new Map<number, number>();
  const yearFinishes = new Map<number, ReadingFinishEvent[]>();
  let finishedThisYear = 0;
  let totalFinished = 0;
  let undatedFinished = 0;
  const ratingsThisYear: number[] = [];

  for (const finish of finishes) {
    totalFinished += 1;
    const jalali = isoToJalali(finish.finishedAt);
    if (!jalali) {
      undatedFinished += 1;
      continue;
    }

    yearCounts.set(jalali.jy, (yearCounts.get(jalali.jy) ?? 0) + 1);
    const bucket = yearFinishes.get(jalali.jy) ?? [];
    bucket.push(finish);
    yearFinishes.set(jalali.jy, bucket);

    if (jalali.jy === year) {
      finishedThisYear += 1;
      if (jalali.jm >= 1 && jalali.jm <= 12) {
        monthCounts[jalali.jm - 1] += 1;
      }
      if (finish.rating != null && Number.isFinite(finish.rating)) {
        ratingsThisYear.push(finish.rating);
      }
    }
  }

  // All years with dated finishes only — no fixed window pad.
  const years: ReadingYearStat[] = [...yearCounts.entries()]
    .map(([y, count]) => ({ year: y, count }))
    .sort((a, b) => b.year - a.year);

  const yearShelves: ReadingYearShelf[] = years.map(({ year: y, count }) => {
    const shelfID = `year-${y}`;
    const events = [...(yearFinishes.get(y) ?? [])].sort((a, b) => {
      const byDate = b.finishedAt.localeCompare(a.finishedAt);
      if (byDate !== 0) return byDate;
      return a.bookID.localeCompare(b.bookID);
    });
    const Books = events.map((finish, index) =>
      toShelfBook(metaByID.get(finish.bookID), finish, index, shelfID),
    );
    return { Year: y, Count: count, Books };
  });

  const months: ReadingMonthStat[] = monthCounts.map((count, index) => ({
    month: index + 1,
    label: JALALI_MONTH_NAMES_FA[index],
    shortLabel: MONTH_SHORT_FA[index],
    count,
  }));

  const avgRatingThisYear =
    ratingsThisYear.length > 0
      ? Math.round(
          (ratingsThisYear.reduce((sum, n) => sum + n, 0) /
            ratingsThisYear.length) *
            10,
        ) / 10
      : null;

  return {
    focusYear: year,
    finishedThisYear,
    readingNow,
    avgRatingThisYear,
    totalFinished,
    undatedFinished,
    months,
    years,
    yearShelves,
  };
}

/**
 * Personal annual reading stats across all libraries owned by the user.
 * Finish events come from ReadingRecords (incl. inactive reread history)
 * with a legacy fallback to Books when no read records exist.
 * Years/months use the Jalali calendar from finish ISO dates.
 * Year shelves list every dated finish as a browsable spine group.
 */
export async function getAnnualReadingStats(
  ownerUserID: string,
  focusYear?: number,
): Promise<AnnualReadingStats> {
  const today = todayJalali();
  const year = focusYear ?? today.jy;

  const bookRows = await db
    .select({
      bookID: books.BookID,
      status: books.ReadingStatus,
      finishedAt: books.ReadingFinishedAt,
      rating: books.UserRating,
      Title: books.Title,
      Author: books.Author,
      Publisher: books.Publisher,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
      MasterpieceTier: books.MasterpieceTier,
      PageCount: books.PageCount,
      TrimSize: books.TrimSize,
      VolumeNumber: books.VolumeNumber,
      TotalVolumes: books.TotalVolumes,
      ReadingProgressPercent: books.ReadingProgressPercent,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(libraries.OwnerUserID, ownerUserID),
        eq(libraries.IsActive, true),
        eq(books.IsActive, true),
      ),
    );

  const bookIDs = bookRows.map((r) => r.bookID);
  const recordRows =
    bookIDs.length === 0
      ? []
      : await db
          .select({
            bookID: readingRecords.BookID,
            status: readingRecords.Status,
            finishedAt: readingRecords.FinishedAt,
            rating: readingRecords.Rating,
          })
          .from(readingRecords)
          .where(inArray(readingRecords.BookID, bookIDs));

  const readingNow = bookRows.filter((r) => r.status === "reading").length;
  const mappedBooks: ReadingStatsBookRow[] = bookRows.map((r) => ({
    bookID: r.bookID,
    status: r.status ?? "unread",
    finishedAt: r.finishedAt ?? "",
    rating: r.rating,
    Title: r.Title,
    Author: r.Author ?? "",
    Publisher: r.Publisher ?? "",
    CoverPath: r.CoverPath ?? null,
    CoverColor: r.CoverColor ?? "",
    MasterpieceTier: r.MasterpieceTier ?? "",
    PageCount: r.PageCount ?? null,
    TrimSize: r.TrimSize ?? "",
    VolumeNumber: r.VolumeNumber ?? "",
    TotalVolumes: r.TotalVolumes ?? "",
    ReadingProgressPercent: r.ReadingProgressPercent ?? 0,
  }));
  const finishes = collectReadingFinishEvents(
    mappedBooks,
    recordRows.map((r) => ({
      bookID: r.bookID,
      status: r.status ?? "unread",
      finishedAt: r.finishedAt ?? "",
      rating: r.rating,
    })),
  );

  return buildAnnualReadingStats({
    focusYear: year,
    readingNow,
    finishes,
    bookRows: mappedBooks,
  });
}
