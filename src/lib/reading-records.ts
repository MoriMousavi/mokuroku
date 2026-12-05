import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { readingRecords } from "@/lib/db/schema";
import { compareIsoDates } from "@/lib/dates/jalali";
import { normalizeRating } from "@/lib/rating";

export type ActiveReadingInput = {
  bookID: string;
  actorUserID: string;
  status: string;
  startedAt?: string;
  finishedAt?: string;
  progressPercent?: number;
  rating?: number | null;
  notes?: string;
  quotes?: string;
};

function normalizeProgress(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** Validate start/end ISO dates; throws `invalid_reading_dates` if end < start. */
export function assertReadingDates(
  startedAt: string,
  finishedAt: string,
): void {
  if (startedAt && finishedAt && compareIsoDates(finishedAt, startedAt) < 0) {
    throw new Error("invalid_reading_dates");
  }
}

/**
 * Upsert the active ReadingRecord for a book and return the payload
 * that should be mirrored onto the Books denormalized columns.
 */
export async function upsertActiveReadingRecord(
  input: ActiveReadingInput,
): Promise<{
  ReadingStatus: string;
  ReadingStartedAt: string;
  ReadingFinishedAt: string;
  ReadingProgressPercent: number;
  UserRating: number | null;
  ReadingNotes: string;
  Quotes: string;
}> {
  const startedAt = (input.startedAt ?? "").trim().slice(0, 10);
  let finishedAt = (input.finishedAt ?? "").trim().slice(0, 10);
  // Soft-fix inconsistent stored dates so rating/status updates still succeed.
  try {
    assertReadingDates(startedAt, finishedAt);
  } catch {
    finishedAt = "";
  }

  let status = input.status || "unread";
  if (status === "unread") {
    // Keep dates empty for unread unless user somehow sent them — clear.
  }
  // Auto-mark read when a finish date is present (user can override status later).
  if (
    finishedAt &&
    status !== "abandoned" &&
    status !== "paused" &&
    status !== "read"
  ) {
    status = "read";
  }

  const progress =
    status === "read"
      ? 100
      : status === "unread"
        ? 0
        : normalizeProgress(input.progressPercent);

  // undefined = leave existing rating alone; null = clear; number = set.
  let rating: number | null | undefined = undefined;
  if (input.rating === null) rating = null;
  else if (input.rating !== undefined) {
    rating = normalizeRating(input.rating);
  }

  const notes = (input.notes ?? "").trim();
  const quotes = (input.quotes ?? "").trim();
  const now = new Date().toISOString();

  const existing = await db
    .select()
    .from(readingRecords)
    .where(
      and(
        eq(readingRecords.BookID, input.bookID),
        eq(readingRecords.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  const nextRating =
    rating !== undefined ? rating : (existing?.Rating ?? null);

  if (existing) {
    await db
      .update(readingRecords)
      .set({
        Status: status,
        StartedAt: status === "unread" ? "" : startedAt,
        FinishedAt:
          status === "unread" || status === "reading" ? (finishedAt || "") : finishedAt,
        ProgressPercent: progress,
        Rating: nextRating,
        Notes: notes,
        Quotes: quotes,
        ModifiedBy: input.actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(readingRecords.ReadingRecordID, existing.ReadingRecordID));
  } else {
    await db.insert(readingRecords).values({
      ReadingRecordID: randomUUID(),
      BookID: input.bookID,
      Status: status,
      StartedAt: status === "unread" ? "" : startedAt,
      FinishedAt:
        status === "unread" || status === "reading"
          ? finishedAt || ""
          : finishedAt,
      ProgressPercent: progress,
      Rating: nextRating,
      Notes: notes,
      Quotes: quotes,
      IsActive: true,
      CreatedBy: input.actorUserID,
      CreatedDateTime: now,
      ModifiedBy: input.actorUserID,
      ModifiedDateTime: now,
    });
  }

  const startedOut = status === "unread" ? "" : startedAt;
  const finishedOut =
    status === "unread"
      ? ""
      : status === "reading"
        ? finishedAt || ""
        : finishedAt;

  return {
    ReadingStatus: status,
    ReadingStartedAt: startedOut,
    ReadingFinishedAt: finishedOut,
    ReadingProgressPercent: progress,
    UserRating: nextRating,
    ReadingNotes: notes,
    Quotes: quotes,
  };
}

/** Earlier completed readings (rereads); stored as inactive history rows. */
export async function insertPastReadings(
  bookID: string,
  actorUserID: string,
  readings: Array<{ startedAt?: string; finishedAt?: string }>,
): Promise<number> {
  const now = new Date().toISOString();
  let inserted = 0;
  for (const r of readings.slice(0, 20)) {
    const startedAt = (r.startedAt ?? "").trim().slice(0, 10);
    const finishedAt = (r.finishedAt ?? "").trim().slice(0, 10);
    if (!startedAt && !finishedAt) continue;
    assertReadingDates(startedAt, finishedAt);
    await db.insert(readingRecords).values({
      ReadingRecordID: randomUUID(),
      BookID: bookID,
      Status: "read",
      StartedAt: startedAt,
      FinishedAt: finishedAt,
      ProgressPercent: 100,
      Rating: null,
      Notes: "",
      Quotes: "",
      IsActive: false,
      CreatedBy: actorUserID,
      CreatedDateTime: now,
      ModifiedBy: actorUserID,
      ModifiedDateTime: now,
    });
    inserted += 1;
  }
  return inserted;
}