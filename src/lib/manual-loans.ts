import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, libraries, manualLoans } from "@/lib/db/schema";

export type ManualLoanDirection = "out" | "in";

export type ManualLoanView = {
  ManualLoanID: string;
  Direction: ManualLoanDirection;
  BookID: string;
  Title: string;
  Author: string;
  CoverPath: string | null;
  CoverColor: string | null;
  PersonName: string;
  PersonContact: string;
  Note: string;
  LentAt: string;
  DueAt: string | null;
  ReturnedAt: string | null;
};

export async function listManualLoans(
  ownerUserID: string,
  direction: ManualLoanDirection,
): Promise<ManualLoanView[]> {
  const rows = await db
    .select({
      ManualLoanID: manualLoans.ManualLoanID,
      Direction: manualLoans.Direction,
      BookID: manualLoans.BookID,
      BookTitle: manualLoans.BookTitle,
      BookAuthor: manualLoans.BookAuthor,
      Title: books.Title,
      Author: books.Author,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
      PersonName: manualLoans.PersonName,
      PersonContact: manualLoans.PersonContact,
      Note: manualLoans.Note,
      LentAt: manualLoans.LentAt,
      DueAt: manualLoans.DueAt,
      ReturnedAt: manualLoans.ReturnedAt,
    })
    .from(manualLoans)
    .leftJoin(books, eq(books.BookID, manualLoans.BookID))
    .where(
      and(
        eq(manualLoans.OwnerUserID, ownerUserID),
        eq(manualLoans.Direction, direction),
        eq(manualLoans.IsActive, true),
      ),
    )
    .orderBy(desc(manualLoans.LentAt));
  return rows.map((r) => ({
    ManualLoanID: r.ManualLoanID,
    Direction: r.Direction === "in" ? "in" : "out",
    BookID: r.BookID,
    Title: r.Title ?? r.BookTitle,
    Author: r.Author ?? r.BookAuthor,
    CoverPath: r.CoverPath ?? null,
    CoverColor: r.CoverColor ?? null,
    PersonName: r.PersonName,
    PersonContact: r.PersonContact,
    Note: r.Note,
    LentAt: r.LentAt,
    DueAt: r.DueAt,
    ReturnedAt: r.ReturnedAt,
  }));
}

async function ownsBook(ownerUserID: string, bookID: string) {
  const row = await db
    .select({ BookID: books.BookID })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.BookID, bookID),
        eq(books.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return !!row;
}

export async function createManualLoan(params: {
  ownerUserID: string;
  direction: ManualLoanDirection;
  bookID?: string;
  bookTitle?: string;
  bookAuthor?: string;
  personName: string;
  personContact?: string;
  note?: string;
  lentAt?: string;
  dueAt?: string;
}) {
  const name = params.personName.trim().slice(0, 120);
  if (!name) throw new Error("name_required");
  const bookID = params.bookID?.trim() ?? "";
  const bookTitle = (params.bookTitle ?? "").trim().slice(0, 300);

  if (params.direction === "out") {
    if (!bookID || !(await ownsBook(params.ownerUserID, bookID))) {
      throw new Error("not_found");
    }
    const open = await db
      .select({ id: manualLoans.ManualLoanID })
      .from(manualLoans)
      .where(
        and(
          eq(manualLoans.BookID, bookID),
          eq(manualLoans.Direction, "out"),
          eq(manualLoans.IsActive, true),
          isNull(manualLoans.ReturnedAt),
        ),
      )
      .limit(1)
      .then((rows) => rows[0]);
    if (open) throw new Error("already_lent");
  } else {
    if (bookID && !(await ownsBook(params.ownerUserID, bookID))) {
      throw new Error("not_found");
    }
    if (!bookID && !bookTitle) throw new Error("title_required");
  }

  const now = new Date().toISOString();
  const row = {
    ManualLoanID: randomUUID(),
    OwnerUserID: params.ownerUserID,
    Direction: params.direction,
    BookID: bookID,
    BookTitle: bookTitle,
    BookAuthor: (params.bookAuthor ?? "").trim().slice(0, 300),
    PersonName: name,
    PersonContact: (params.personContact ?? "").trim().slice(0, 200),
    Note: (params.note ?? "").trim().slice(0, 500),
    LentAt: params.lentAt?.trim() || now,
    DueAt: params.dueAt?.trim() || null,
    ReturnedAt: null,
    IsActive: true,
    CreatedBy: params.ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db.insert(manualLoans).values(row);
  return row;
}

export async function updateManualLoan(params: {
  ownerUserID: string;
  loanID: string;
  action: "return" | "reopen" | "delete";
}) {
  const loan = await db
    .select()
    .from(manualLoans)
    .where(
      and(
        eq(manualLoans.ManualLoanID, params.loanID),
        eq(manualLoans.OwnerUserID, params.ownerUserID),
        eq(manualLoans.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (!loan) throw new Error("not_found");
  const now = new Date().toISOString();
  const patch =
    params.action === "return"
      ? { ReturnedAt: now }
      : params.action === "reopen"
        ? { ReturnedAt: null }
        : { IsActive: false };
  await db
    .update(manualLoans)
    .set({ ...patch, ModifiedBy: params.ownerUserID, ModifiedDateTime: now })
    .where(eq(manualLoans.ManualLoanID, params.loanID));
}

export async function listOwnerBooksBrief(ownerUserID: string) {
  return db
    .select({ BookID: books.BookID, Title: books.Title, Author: books.Author })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
      ),
    )
    .orderBy(books.Title);
}
