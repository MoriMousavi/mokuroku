import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  books,
  lendingRequests,
  libraries,
  users,
  type LendingRequest,
  type LendingStatus,
} from "@/lib/db/schema";

const REQUEST_CAP = 10;
const APPROVED_CAP = 5;

async function countBorrowerActive(
  borrowerUserID: string,
  statuses: LendingStatus[],
) {
  const row = await db
    .select({ count: sql<number>`count(*)` })
    .from(lendingRequests)
    .where(
      and(
        eq(lendingRequests.BorrowerUserID, borrowerUserID),
        inArray(lendingRequests.Status, statuses),
      ),
    )
    .then((rows) => Number(rows[0]?.count ?? 0));
  return row;
}

export async function adjustReputation(
  userID: string,
  delta: number,
  actorUserID: string,
) {
  const current = await db
    .select({ ReputationScore: users.ReputationScore })
    .from(users)
    .where(eq(users.UserID, userID))
    .limit(1)
    .then((rows) => rows[0]);
  if (!current) return;
  const next = Math.max(
    0,
    Math.min(200, Number(current.ReputationScore ?? 100) + delta),
  );
  const now = new Date().toISOString();
  await db
    .update(users)
    .set({
      ReputationScore: next,
      ModifiedBy: actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(users.UserID, userID));
}

export async function createLendingRequest(params: {
  borrowerUserID: string;
  bookID: string;
  message?: string;
}): Promise<LendingRequest> {
  if (params.borrowerUserID.trim().length === 0) {
    throw new Error("unauthorized");
  }

  const bookRow = await db
    .select({
      book: books,
      library: libraries,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.BookID, params.bookID),
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  if (!bookRow) throw new Error("not_found");
  if (bookRow.library.AccessLevel === "private") {
    throw new Error("not_found");
  }
  if (bookRow.library.OwnerUserID === params.borrowerUserID) {
    throw new Error("own_book");
  }

  const open = await db
    .select({ LendingRequestID: lendingRequests.LendingRequestID })
    .from(lendingRequests)
    .where(
      and(
        eq(lendingRequests.BookID, params.bookID),
        eq(lendingRequests.BorrowerUserID, params.borrowerUserID),
        inArray(lendingRequests.Status, ["requested", "approved"]),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (open) throw new Error("already_open");

  const requestedCount = await countBorrowerActive(params.borrowerUserID, [
    "requested",
  ]);
  if (requestedCount >= REQUEST_CAP) throw new Error("request_cap");

  const approvedCount = await countBorrowerActive(params.borrowerUserID, [
    "approved",
  ]);
  if (approvedCount >= APPROVED_CAP) throw new Error("approved_cap");

  const now = new Date().toISOString();
  const row: LendingRequest = {
    LendingRequestID: randomUUID(),
    BookID: bookRow.book.BookID,
    LibraryID: bookRow.library.LibraryID,
    OwnerUserID: bookRow.library.OwnerUserID,
    BorrowerUserID: params.borrowerUserID,
    Status: "requested",
    Message: (params.message ?? "").trim().slice(0, 500),
    OwnerNote: "",
    RequestedAt: now,
    DecidedAt: null,
    ReturnedAt: null,
    CreatedBy: params.borrowerUserID,
    CreatedDateTime: now,
    ModifiedBy: params.borrowerUserID,
    ModifiedDateTime: now,
  };
  await db.insert(lendingRequests).values(row);
  return row;
}

export async function decideLendingRequest(params: {
  actorUserID: string;
  requestID: string;
  decision: "approved" | "rejected" | "returned" | "cancelled";
  ownerNote?: string;
}): Promise<LendingRequest> {
  const row = await db
    .select()
    .from(lendingRequests)
    .where(eq(lendingRequests.LendingRequestID, params.requestID))
    .limit(1)
    .then((rows) => rows[0]);
  if (!row) throw new Error("not_found");

  const now = new Date().toISOString();
  let nextStatus: LendingStatus = row.Status as LendingStatus;
  let decidedAt = row.DecidedAt;
  let returnedAt = row.ReturnedAt;

  if (params.decision === "approved" || params.decision === "rejected") {
    if (row.OwnerUserID !== params.actorUserID) throw new Error("forbidden");
    if (row.Status !== "requested") throw new Error("invalid_status");
    if (params.decision === "approved") {
      const approvedCount = await countBorrowerActive(row.BorrowerUserID, [
        "approved",
      ]);
      if (approvedCount >= APPROVED_CAP) throw new Error("approved_cap");
    }
    nextStatus = params.decision;
    decidedAt = now;
    if (params.decision === "approved") {
      await adjustReputation(row.BorrowerUserID, 1, params.actorUserID);
      await adjustReputation(row.OwnerUserID, 1, params.actorUserID);
    } else {
      await adjustReputation(row.BorrowerUserID, -1, params.actorUserID);
    }
  } else if (params.decision === "returned") {
    if (
      row.OwnerUserID !== params.actorUserID &&
      row.BorrowerUserID !== params.actorUserID
    ) {
      throw new Error("forbidden");
    }
    if (row.Status !== "approved") throw new Error("invalid_status");
    nextStatus = "returned";
    returnedAt = now;
    await adjustReputation(row.BorrowerUserID, 2, params.actorUserID);
    await adjustReputation(row.OwnerUserID, 1, params.actorUserID);
  } else if (params.decision === "cancelled") {
    if (row.BorrowerUserID !== params.actorUserID) throw new Error("forbidden");
    if (row.Status !== "requested") throw new Error("invalid_status");
    nextStatus = "cancelled";
    decidedAt = now;
  }

  await db
    .update(lendingRequests)
    .set({
      Status: nextStatus,
      OwnerNote:
        params.ownerNote !== undefined
          ? params.ownerNote.trim().slice(0, 500)
          : row.OwnerNote,
      DecidedAt: decidedAt,
      ReturnedAt: returnedAt,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(lendingRequests.LendingRequestID, params.requestID));

  const refreshed = await db
    .select()
    .from(lendingRequests)
    .where(eq(lendingRequests.LendingRequestID, params.requestID))
    .limit(1)
    .then((rows) => rows[0]);
  if (!refreshed) throw new Error("not_found");
  return refreshed;
}

export type LendingView = {
  LendingRequestID: string;
  Status: string;
  Message: string;
  OwnerNote: string;
  RequestedAt: string;
  DecidedAt: string | null;
  ReturnedAt: string | null;
  BookID: string;
  Title: string;
  Author: string;
  CoverPath: string | null;
  CoverColor: string | null;
  LibraryID: string;
  LibraryName: string;
  OwnerUserID: string;
  OwnerDisplayName: string;
  BorrowerUserID: string;
  BorrowerDisplayName: string;
};

async function mapLendingRows(
  rows: Array<{
    req: LendingRequest;
    Title: string;
    Author: string;
    CoverPath: string | null;
    CoverColor: string | null;
    LibraryName: string;
    OwnerDisplayName: string;
    BorrowerDisplayName: string;
  }>,
): Promise<LendingView[]> {
  return rows.map((r) => ({
    LendingRequestID: r.req.LendingRequestID,
    Status: r.req.Status,
    Message: r.req.Message,
    OwnerNote: r.req.OwnerNote,
    RequestedAt: r.req.RequestedAt,
    DecidedAt: r.req.DecidedAt,
    ReturnedAt: r.req.ReturnedAt,
    BookID: r.req.BookID,
    Title: r.Title,
    Author: r.Author,
    CoverPath: r.CoverPath,
    CoverColor: r.CoverColor,
    LibraryID: r.req.LibraryID,
    LibraryName: r.LibraryName,
    OwnerUserID: r.req.OwnerUserID,
    OwnerDisplayName: r.OwnerDisplayName,
    BorrowerUserID: r.req.BorrowerUserID,
    BorrowerDisplayName: r.BorrowerDisplayName,
  }));
}

export async function listOutgoingLending(
  ownerUserID: string,
): Promise<LendingView[]> {
  const owner = users;
  const borrower = users;
  // drizzle aliases are awkward; do two-step join via raw selects
  const rows = await db
    .select({
      req: lendingRequests,
      Title: books.Title,
      Author: books.Author,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
      LibraryName: libraries.Name,
      OwnerDisplayName: users.DisplayName,
    })
    .from(lendingRequests)
    .innerJoin(books, eq(books.BookID, lendingRequests.BookID))
    .innerJoin(libraries, eq(libraries.LibraryID, lendingRequests.LibraryID))
    .innerJoin(users, eq(users.UserID, lendingRequests.OwnerUserID))
    .where(eq(lendingRequests.OwnerUserID, ownerUserID))
    .orderBy(desc(lendingRequests.RequestedAt));

  const borrowerIds = [...new Set(rows.map((r) => r.req.BorrowerUserID))];
  const borrowerMap = new Map<string, string>();
  if (borrowerIds.length > 0) {
    const people = await db
      .select({ UserID: users.UserID, DisplayName: users.DisplayName })
      .from(users)
      .where(inArray(users.UserID, borrowerIds));
    for (const p of people) borrowerMap.set(p.UserID, p.DisplayName);
  }

  void owner;
  void borrower;
  void or;
  void asc;

  return mapLendingRows(
    rows.map((r) => ({
      ...r,
      BorrowerDisplayName:
        borrowerMap.get(r.req.BorrowerUserID) ?? r.req.BorrowerUserID,
    })),
  );
}

export async function listIncomingLending(
  borrowerUserID: string,
): Promise<LendingView[]> {
  const rows = await db
    .select({
      req: lendingRequests,
      Title: books.Title,
      Author: books.Author,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
      LibraryName: libraries.Name,
      BorrowerDisplayName: users.DisplayName,
    })
    .from(lendingRequests)
    .innerJoin(books, eq(books.BookID, lendingRequests.BookID))
    .innerJoin(libraries, eq(libraries.LibraryID, lendingRequests.LibraryID))
    .innerJoin(users, eq(users.UserID, lendingRequests.BorrowerUserID))
    .where(eq(lendingRequests.BorrowerUserID, borrowerUserID))
    .orderBy(desc(lendingRequests.RequestedAt));

  const ownerIds = [...new Set(rows.map((r) => r.req.OwnerUserID))];
  const ownerMap = new Map<string, string>();
  if (ownerIds.length > 0) {
    const people = await db
      .select({ UserID: users.UserID, DisplayName: users.DisplayName })
      .from(users)
      .where(inArray(users.UserID, ownerIds));
    for (const p of people) ownerMap.set(p.UserID, p.DisplayName);
  }

  return mapLendingRows(
    rows.map((r) => ({
      ...r,
      OwnerDisplayName: ownerMap.get(r.req.OwnerUserID) ?? r.req.OwnerUserID,
    })),
  );
}
