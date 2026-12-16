/**
 * Offline verification for annual reading-stats aggregation shapes:
 * empty, partial/undated, Jalali months, multi-volume, gifts (ignored), rereads.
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
  }

  // Partial / undated + Jalali months + gift book finish still counts
  {
    const books: ReadingStatsBookRow[] = [
      {
        bookID: "b1",
        status: "read",
        finishedAt: finishIso(1404, 1, 15),
        rating: 8,
      },
      {
        bookID: "b2",
        status: "read",
        finishedAt: "",
        rating: null,
      },
      {
        bookID: "b-gift",
        status: "read",
        finishedAt: finishIso(1404, 7, 1),
        rating: 7,
      },
      {
        bookID: "b-vol1",
        status: "read",
        finishedAt: finishIso(1404, 7, 10),
        rating: 9,
      },
      {
        bookID: "b-vol2",
        status: "read",
        finishedAt: finishIso(1403, 12, 20),
        rating: 6,
      },
      { bookID: "b-reading", status: "reading", finishedAt: "", rating: null },
    ];
    const finishes = collectReadingFinishEvents(books, []);
    const stats = buildAnnualReadingStats({
      focusYear: 1404,
      readingNow: 1,
      finishes,
    });
    assert(stats.totalFinished === 5, `total ${stats.totalFinished}`);
    assert(stats.undatedFinished === 1, "undated");
    assert(stats.finishedThisYear === 3, `year ${stats.finishedThisYear}`);
    assert(stats.months[0]!.count === 1, "farvardin");
    assert(stats.months[6]!.count === 2, "mehr multi-volume+gift");
    assert(stats.years.find((y) => y.year === 1403)?.count === 1, "prev year");
    assert(stats.avgRatingThisYear === 8, `avg ${stats.avgRatingThisYear}`);
    assert(stats.readingNow === 1, "reading now");
  }

  // Reread: inactive history + current reading — history must still count
  {
    const books: ReadingStatsBookRow[] = [
      {
        bookID: "reread-book",
        status: "reading",
        finishedAt: "",
        rating: 8.5,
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
    });
    assert(stats.totalFinished === 2, "reread total");
    assert(stats.finishedThisYear === 1, "reread this year");
    assert(stats.months[1]!.count === 1, "ordibehesht");
    assert(stats.avgRatingThisYear === 8.5, "rating fallback from book");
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
