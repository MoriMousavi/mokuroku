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

export type AnnualReadingStats = {
  focusYear: number;
  finishedThisYear: number;
  readingNow: number;
  avgRatingThisYear: number | null;
  totalFinished: number;
  undatedFinished: number;
  months: ReadingMonthStat[];
  years: ReadingYearStat[];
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
};

const YEAR_WINDOW = 6;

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

/** Pure aggregator — unit-testable without DB. */
export function buildAnnualReadingStats(input: {
  focusYear: number;
  readingNow: number;
  finishes: ReadingFinishEvent[];
}): AnnualReadingStats {
  const { focusYear: year, readingNow, finishes } = input;
  const monthCounts = Array.from({ length: 12 }, () => 0);
  const yearCounts = new Map<number, number>();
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

  const startYear = year - (YEAR_WINDOW - 1);
  const years: ReadingYearStat[] = [];
  for (let y = startYear; y <= year; y += 1) {
    years.push({ year: y, count: yearCounts.get(y) ?? 0 });
  }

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
  };
}

/**
 * Personal annual reading stats across all libraries owned by the user.
 * Finish events come from ReadingRecords (incl. inactive reread history)
 * with a legacy fallback to Books when no read records exist.
 * Years/months use the Jalali calendar from finish ISO dates.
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
  const finishes = collectReadingFinishEvents(
    bookRows.map((r) => ({
      bookID: r.bookID,
      status: r.status ?? "unread",
      finishedAt: r.finishedAt ?? "",
      rating: r.rating,
    })),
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
  });
}
