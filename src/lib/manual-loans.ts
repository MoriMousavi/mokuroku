import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, libraries, manualLoans } from "@/lib/db/schema";

export type ManualLoanView = {
  ManualLoanID: string;
  BookID: string;
  Title: string;
  Author: string;
  CoverPath: string | null;
  CoverColor: string | null;
  BorrowerName: string;
  BorrowerContact: string;
  Note: string;
  LentAt: string;
  DueAt: string | null;
  ReturnedAt: string | null;
};

export async function listManualLoans(
  ownerUserID: string,
): Promise<ManualLoanView[]> {
  return db
    .select({
      ManualLoanID: manualLoans.ManualLoanID,
      BookID: manualLoans.BookID,
      Title: books.Title,
      Author: books.Author,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
      BorrowerName: manualLoans.BorrowerName,
      BorrowerContact: manualLoans.BorrowerContact,
      Note: manualLoans.Note,
      LentAt: manualLoans.LentAt,
      DueAt: manualLoans.DueAt,
      ReturnedAt: manualLoans.ReturnedAt,
    })
    .from(manualLoans)
    .innerJoin(books, eq(books.BookID, manualLoans.BookID))
    .where(
      and(
        eq(manualLoans.OwnerUserID, ownerUserID),
        eq(manualLoans.IsActive, true),
      ),
    )
    .orderBy(desc(manualLoans.LentAt));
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
  bookID: string;
  borrowerName: string;
  borrowerContact?: string;
  note?: string;
  lentAt?: string;
  dueAt?: string;
}) {
  const name = params.borrowerName.trim().slice(0, 120);
  if (!name) throw new Error("name_required");
  if (!(await ownsBook(params.ownerUserID, params.bookID))) {
    throw new Error("not_found");
  }
  const open = await db
    .select({ id: manualLoans.ManualLoanID })
    .from(manualLoans)
    .where(
      and(
        eq(manualLoans.BookID, params.bookID),
        eq(manualLoans.IsActive, true),
        isNull(manualLoans.ReturnedAt),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (open) throw new Error("already_lent");

  const now = new Date().toISOString();
  const row = {
    ManualLoanID: randomUUID(),
    OwnerUserID: params.ownerUserID,
    BookID: params.bookID,
    BorrowerName: name,
    BorrowerContact: (params.borrowerContact ?? "").trim().slice(0, 200),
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
