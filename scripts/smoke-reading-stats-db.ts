/**
 * Smoke getAnnualReadingStats against local PGlite with reread + undated shapes.
 */
import { randomUUID } from "node:crypto";
import { hashSync } from "bcryptjs";
import { db } from "../src/lib/db";
import { books, libraries, readingRecords, users } from "../src/lib/db/schema";
import { getAnnualReadingStats } from "../src/lib/reading-stats";
import { jalaliToIso } from "../src/lib/dates/jalali";

async function main() {
  const now = new Date().toISOString();
  const userID = randomUUID();
  const libraryID = randomUUID();
  const email = `stats-smoke-${userID.slice(0, 8)}@mokuroku.local`;

  await db.insert(users).values({
    UserID: userID,
    Email: email,
    PasswordHash: hashSync("smoke-pass-1234", 10),
    DisplayName: "آمار",
    IsActive: true,
    MustChangePassword: false,
    Role: "user",
    CreatedBy: "smoke",
    CreatedDateTime: now,
    ModifiedBy: "smoke",
    ModifiedDateTime: now,
  });

  await db.insert(libraries).values({
    LibraryID: libraryID,
    OwnerUserID: userID,
    Name: "کتابخانه آمار",
    IsDefault: true,
    IsActive: true,
    AccessLevel: "private",
    CreatedBy: userID,
    CreatedDateTime: now,
    ModifiedBy: userID,
    ModifiedDateTime: now,
  });

  const mkBook = async (
    title: string,
    status: string,
    finishedAt: string,
    extra?: Partial<typeof books.$inferInsert>,
  ) => {
    const bookID = randomUUID();
    await db.insert(books).values({
      BookID: bookID,
      LibraryID: libraryID,
      Title: title,
      Author: "نویسنده",
      ReadingStatus: status,
      ReadingFinishedAt: finishedAt,
      ReadingStartedAt: finishedAt ? "2024-01-01" : "",
      IsActive: true,
      IsGift: !!extra?.IsGift,
      GiftFrom: extra?.GiftFrom ?? "",
      VolumeNumber: extra?.VolumeNumber ?? "",
      TotalVolumes: extra?.TotalVolumes ?? "",
      UserRating: extra?.UserRating ?? null,
      CreatedBy: userID,
      CreatedDateTime: now,
      ModifiedBy: userID,
      ModifiedDateTime: now,
      ...extra,
    });
    return bookID;
  };

  const dated = jalaliToIso(1404, 1, 20)!;
  const giftID = await mkBook("هدیه", "read", dated, {
    IsGift: true,
    GiftFrom: "دوست",
    UserRating: 8,
  });
  await db.insert(readingRecords).values({
    ReadingRecordID: randomUUID(),
    BookID: giftID,
    Status: "read",
    StartedAt: "2025-03-01",
    FinishedAt: dated,
    ProgressPercent: 100,
    Rating: 8,
    Notes: "",
    Quotes: "",
    IsActive: true,
    CreatedBy: userID,
    CreatedDateTime: now,
    ModifiedBy: userID,
    ModifiedDateTime: now,
  });

  await mkBook("بدون تاریخ", "read", "", { UserRating: 5 });

  const vol1 = await mkBook("مجموعه ج۱", "read", jalaliToIso(1404, 7, 1)!, {
    VolumeNumber: "1",
    TotalVolumes: "2",
    UserRating: 9,
  });
  const vol2 = await mkBook("مجموعه ج۲", "read", jalaliToIso(1404, 7, 5)!, {
    VolumeNumber: "2",
    TotalVolumes: "2",
    UserRating: 7,
  });
  for (const [id, fin, rating] of [
    [vol1, jalaliToIso(1404, 7, 1)!, 9],
    [vol2, jalaliToIso(1404, 7, 5)!, 7],
  ] as const) {
    await db.insert(readingRecords).values({
      ReadingRecordID: randomUUID(),
      BookID: id,
      Status: "read",
      StartedAt: "2025-09-01",
      FinishedAt: fin,
      ProgressPercent: 100,
      Rating: rating,
      Notes: "",
      Quotes: "",
      IsActive: true,
      CreatedBy: userID,
      CreatedDateTime: now,
      ModifiedBy: userID,
      ModifiedDateTime: now,
    });
  }

  // Reread in progress — prior finishes only in inactive records
  const rereadID = await mkBook("بازخوانی", "reading", "", { UserRating: 8.5 });
  await db.insert(readingRecords).values({
    ReadingRecordID: randomUUID(),
    BookID: rereadID,
    Status: "read",
    StartedAt: "2023-01-01",
    FinishedAt: jalaliToIso(1402, 4, 10)!,
    ProgressPercent: 100,
    Rating: null,
    Notes: "",
    Quotes: "",
    IsActive: false,
    CreatedBy: userID,
    CreatedDateTime: now,
    ModifiedBy: userID,
    ModifiedDateTime: now,
  });
  await db.insert(readingRecords).values({
    ReadingRecordID: randomUUID(),
    BookID: rereadID,
    Status: "read",
    StartedAt: "2025-04-01",
    FinishedAt: jalaliToIso(1404, 2, 12)!,
    ProgressPercent: 100,
    Rating: null,
    Notes: "",
    Quotes: "",
    IsActive: false,
    CreatedBy: userID,
    CreatedDateTime: now,
    ModifiedBy: userID,
    ModifiedDateTime: now,
  });
  await db.insert(readingRecords).values({
    ReadingRecordID: randomUUID(),
    BookID: rereadID,
    Status: "reading",
    StartedAt: "2025-12-01",
    FinishedAt: "",
    ProgressPercent: 20,
    Rating: 8.5,
    Notes: "",
    Quotes: "",
    IsActive: true,
    CreatedBy: userID,
    CreatedDateTime: now,
    ModifiedBy: userID,
    ModifiedDateTime: now,
  });

  const stats = await getAnnualReadingStats(userID, 1404);
  console.log(
    JSON.stringify(
      {
        ...stats,
        yearShelves: stats.yearShelves.map((s) => ({
          Year: s.Year,
          Count: s.Count,
          BookTitles: s.Books.map((b) => b.Title),
        })),
      },
      null,
      2,
    ),
  );

  if (stats.totalFinished < 5) {
    throw new Error(`expected >=5 finishes, got ${stats.totalFinished}`);
  }
  if (stats.undatedFinished !== 1) {
    throw new Error(`undated ${stats.undatedFinished}`);
  }
  if (stats.readingNow !== 1) {
    throw new Error(`readingNow ${stats.readingNow}`);
  }
  if (stats.months[6]!.count !== 2) {
    throw new Error(`mehr count ${stats.months[6]!.count}`);
  }
  if (stats.finishedThisYear < 4) {
    throw new Error(`finishedThisYear ${stats.finishedThisYear}`);
  }
  const datedCount = stats.years.reduce((sum, y) => sum + y.count, 0);
  if (datedCount + stats.undatedFinished !== stats.totalFinished) {
    throw new Error(
      `reconcile fail dated=${datedCount} undated=${stats.undatedFinished} total=${stats.totalFinished}`,
    );
  }
  if (stats.years.some((y) => y.count === 0)) {
    throw new Error("unexpected zero-pad year");
  }
  if (!stats.years.some((y) => y.year === 1402)) {
    throw new Error("expected year 1402 from reread history");
  }
  for (const shelf of stats.yearShelves) {
    if (shelf.Books.length !== shelf.Count) {
      throw new Error(
        `shelf ${shelf.Year} books ${shelf.Books.length} != count ${shelf.Count}`,
      );
    }
  }
  console.log("smoke-reading-stats-db: ok");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
