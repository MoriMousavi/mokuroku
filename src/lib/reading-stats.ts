import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, libraries } from "@/lib/db/schema";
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
 * Personal annual reading stats across all libraries owned by the user.
 * Years/months use the Jalali calendar from ReadingFinishedAt.
 */
export async function getAnnualReadingStats(
  ownerUserID: string,
  focusYear?: number,
): Promise<AnnualReadingStats> {
  const today = todayJalali();
  const year = focusYear ?? today.jy;

  const rows = await db
    .select({
      Status: books.ReadingStatus,
      FinishedAt: books.ReadingFinishedAt,
      Rating: books.UserRating,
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

  const monthCounts = Array.from({ length: 12 }, () => 0);
  const yearCounts = new Map<number, number>();
  let finishedThisYear = 0;
  let readingNow = 0;
  let totalFinished = 0;
  let undatedFinished = 0;
  const ratingsThisYear: number[] = [];

  for (const row of rows) {
    if (row.Status === "reading") readingNow += 1;

    const isFinished = row.Status === "read";
    if (!isFinished) continue;
    totalFinished += 1;

    const jalali = isoToJalali(row.FinishedAt);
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
      if (row.Rating != null && Number.isFinite(row.Rating)) {
        ratingsThisYear.push(row.Rating);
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
