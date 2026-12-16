/**
 * Offline verification for annual reading-stats aggregation shapes:
 * empty, partial/undated, Jalali months, multi-volume, gifts (ignored), rereads,
 * dynamic all-years shelves (no fixed 6-year pad).
 */
import {
  buildAnnualReadingStats,
  collectReadingFinishEvents,
  type ReadingStatsBookRow,
} from "../src/lib/reading-stats";
import { jalaliToIso } from "../src/lib/dates/jalali";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

function finishIso(jy: number, jm: number, jd: number): string {
  const iso = jalaliToIso(jy, jm, jd);
  assert(iso, `invalid jalali ${jy}/${jm}/${jd}`);
  return iso;
}

function datedSum(stats: { years: Array<{ count: number }> }) {
  return stats.years.reduce((sum, y) => sum + y.count, 0);
}

function run() {
  // Empty
  {
    const stats = buildAnnualReadingStats({
      focusYear: 1404,
      readingNow: 0,
      finishes: [],
    });
    assert(stats.totalFinished === 0, "empty total");
    assert(stats.finishedThisYear === 0, "empty year");
    assert(stats.months.every((m) => m.count === 0), "empty months");
    assert(stats.years.length === 0, "no padded empty years");
    assert(stats.yearShelves.length === 0, "no empty shelves");
  }

  // Partial / undated + Jalali months + gift book finish still counts
  {
    const books: ReadingStatsBookRow[] = [
      {
        bookID: "b1",
        status: "read",
        finishedAt: finishIso(1404, 1, 15),
        rating: 8,
        Title: "کتاب یک",
        Author: "نویسنده",
      },
      {
        bookID: "b2",
        status: "read",
        finishedAt: "",
        rating: null,
        Title: "بدون تاریخ",
      },
      {
        bookID: "b-gift",
        status: "read",
        finishedAt: finishIso(1404, 7, 1),
        rating: 7,
        Title: "هدیه",
      },
      {
        bookID: "b-vol1",
        status: "read",
        finishedAt: finishIso(1404, 7, 10),
        rating: 9,
        Title: "جلد ۱",
        VolumeNumber: "1",
        TotalVolumes: "2",
      },
      {
        bookID: "b-vol2",
        status: "read",
        finishedAt: finishIso(1403, 12, 20),
        rating: 6,
        Title: "جلد ۲",
        VolumeNumber: "2",
        TotalVolumes: "2",
      },
      {
        bookID: "b-old",
        status: "read",
        finishedAt: finishIso(1395, 3, 1),
        rating: 5,
        Title: "قدیمی",
      },
      { bookID: "b-reading", status: "reading", finishedAt: "", rating: null },
    ];
    const finishes = collectReadingFinishEvents(books, []);
    const stats = buildAnnualReadingStats({
      focusYear: 1404,
      readingNow: 1,
      finishes,
      bookRows: books,
    });
    assert(stats.totalFinished === 6, `total ${stats.totalFinished}`);
    assert(stats.undatedFinished === 1, "undated");
    assert(stats.finishedThisYear === 3, `year ${stats.finishedThisYear}`);
    assert(stats.months[0]!.count === 1, "farvardin");
    assert(stats.months[6]!.count === 2, "mehr multi-volume+gift");
    assert(stats.years.find((y) => y.year === 1403)?.count === 1, "prev year");
    assert(stats.years.find((y) => y.year === 1395)?.count === 1, "old year shown");
    assert(
      !stats.years.some((y) => y.count === 0),
      "no zero-pad years",
    );
    assert(
      datedSum(stats) + stats.undatedFinished === stats.totalFinished,
      "years + undated === total",
    );
    assert(stats.yearShelves.length === stats.years.length, "shelf per year");
    const shelf1404 = stats.yearShelves.find((s) => s.Year === 1404);
    assert(shelf1404?.Count === 3, "1404 shelf count");
    assert(shelf1404?.Books.length === 3, "1404 shelf books match count");
    assert(
      shelf1404?.Books.every((b) => b.Title && b.BookID),
      "shelf books have titles",
    );
    const shelf1395 = stats.yearShelves.find((s) => s.Year === 1395);
    assert(shelf1395?.Books[0]?.Title === "قدیمی", "old year shelf book");
    assert(stats.avgRatingThisYear === 8, `avg ${stats.avgRatingThisYear}`);
    assert(stats.readingNow === 1, "reading now");
    // Newest year first
    assert(stats.years[0]!.year === 1404, "newest first");
  }

  // Reread: inactive history + current reading — history must still count
  {
    const books: ReadingStatsBookRow[] = [
      {
        bookID: "reread-book",
        status: "reading",
        finishedAt: "",
        rating: 8.5,
        Title: "بازخوانی",
      },
    ];
    const records = [
      {
        bookID: "reread-book",
        status: "read",
        finishedAt: finishIso(1402, 5, 1),
        rating: null,
      },
      {
        bookID: "reread-book",
        status: "read",
        finishedAt: finishIso(1404, 2, 10),
        rating: null,
      },
      {
        bookID: "reread-book",
        status: "reading",
        finishedAt: "",
        rating: 8.5,
      },
    ];
    const finishes = collectReadingFinishEvents(books, records);
    assert(finishes.length === 2, `reread finishes ${finishes.length}`);
    const stats = buildAnnualReadingStats({
      focusYear: 1404,
      readingNow: 1,
      finishes,
      bookRows: books,
    });
    assert(stats.totalFinished === 2, "reread total");
    assert(stats.finishedThisYear === 1, "reread this year");
    assert(stats.months[1]!.count === 1, "ordibehesht");
    assert(stats.avgRatingThisYear === 8.5, "rating fallback from book");
    assert(
      datedSum(stats) + stats.undatedFinished === stats.totalFinished,
      "reread reconcile",
    );
    const y1402 = stats.yearShelves.find((s) => s.Year === 1402);
    assert(y1402?.Books.length === 1, "reread prior year shelf");
    assert(y1402?.Books[0]?.Title === "بازخوانی", "reread title on shelf");
  }

  // Active read record should not double-count with book columns
  {
    const books: ReadingStatsBookRow[] = [
      {
        bookID: "dup",
        status: "read",
        finishedAt: finishIso(1404, 3, 1),
        rating: 5,
      },
    ];
    const records = [
      {
        bookID: "dup",
        status: "read",
        finishedAt: finishIso(1404, 3, 1),
        rating: 5,
      },
    ];
    const finishes = collectReadingFinishEvents(books, records);
    assert(finishes.length === 1, "no double count");
  }

  console.log("verify-reading-stats: ok");
}

run();
