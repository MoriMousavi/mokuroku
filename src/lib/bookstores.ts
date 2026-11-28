import { randomUUID } from "node:crypto";
import { and, asc, eq, ilike } from "drizzle-orm";
import { BUILTIN_BOOKSTORE_NAMES } from "@/lib/catalogs/bookstores";
import { db } from "@/lib/db";
import { books, bookstores, libraries, type Bookstore } from "@/lib/db/schema";

export { BUILTIN_BOOKSTORE_NAMES };

export async function ensureBuiltinBookstores(
  ownerUserID: string,
): Promise<void> {
  for (const name of BUILTIN_BOOKSTORE_NAMES) {
    const existing = await db
      .select({ BookstoreID: bookstores.BookstoreID })
      .from(bookstores)
      .where(
        and(
          eq(bookstores.OwnerUserID, ownerUserID),
          eq(bookstores.IsActive, true),
          eq(bookstores.Name, name),
        ),
      )
      .limit(1)
      .then((rows) => rows[0]);
    if (existing) continue;
    const now = new Date().toISOString();
    await db.insert(bookstores).values({
      BookstoreID: randomUUID(),
      OwnerUserID: ownerUserID,
      Name: name,
      Notes: "",
      PhotoPath: null,
      Address: "",
      IsOnline: false,
      UserRating: null,
      IsBuiltin: true,
      IsActive: true,
      CreatedBy: ownerUserID,
      CreatedDateTime: now,
      ModifiedBy: ownerUserID,
      ModifiedDateTime: now,
    });
  }
}

export async function listBookstoresForUser(
  ownerUserID: string,
  query?: string,
): Promise<Bookstore[]> {
  await ensureBuiltinBookstores(ownerUserID);

  const clauses = [
    eq(bookstores.OwnerUserID, ownerUserID),
    eq(bookstores.IsActive, true),
  ];
  if (query?.trim()) {
    clauses.push(ilike(bookstores.Name, `%${query.trim()}%`));
  }

  const rows = await db
    .select()
    .from(bookstores)
    .where(and(...clauses))
    .orderBy(asc(bookstores.Name));

  // Built-ins first, then alphabetical among the rest (SQL already alpha;
  // re-sort so builtins lead).
  const builtin = new Set<string>(BUILTIN_BOOKSTORE_NAMES);
  return [...rows].sort((a, b) => {
    const aB = builtin.has(a.Name) ? 0 : 1;
    const bB = builtin.has(b.Name) ? 0 : 1;
    if (aB !== bB) return aB - bB;
    return a.Name.localeCompare(b.Name, "fa");
  });
}

export async function createBookstore(params: {
  ownerUserID: string;
  name: string;
  notes?: string;
  address?: string;
  isOnline?: boolean;
  isBuiltin?: boolean;
}): Promise<Bookstore> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");
  const now = new Date().toISOString();
  const row: Bookstore = {
    BookstoreID: randomUUID(),
    OwnerUserID: params.ownerUserID,
    Name: name,
    Notes: (params.notes ?? "").trim(),
    PhotoPath: null,
    Address: (params.address ?? "").trim(),
    IsOnline: params.isOnline ?? false,
    UserRating: null,
    IsBuiltin: params.isBuiltin ?? false,
    IsActive: true,
    CreatedBy: params.ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db.insert(bookstores).values(row);
  return row;
}

export async function getOwnedBookstore(
  ownerUserID: string,
  bookstoreID: string,
): Promise<Bookstore | null> {
  const row = await db
    .select()
    .from(bookstores)
    .where(
      and(
        eq(bookstores.BookstoreID, bookstoreID),
        eq(bookstores.OwnerUserID, ownerUserID),
        eq(bookstores.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return row ?? null;
}

export async function updateBookstorePhoto(params: {
  ownerUserID: string;
  bookstoreID: string;
  photoPath: string;
}): Promise<Bookstore> {
  const owned = await getOwnedBookstore(params.ownerUserID, params.bookstoreID);
  if (!owned) throw new Error("not_found");
  const now = new Date().toISOString();
  await db
    .update(bookstores)
    .set({
      PhotoPath: params.photoPath,
      ModifiedBy: params.ownerUserID,
      ModifiedDateTime: now,
    })
    .where(eq(bookstores.BookstoreID, params.bookstoreID));
  return { ...owned, PhotoPath: params.photoPath, ModifiedDateTime: now };
}

export async function findBookstoreByName(
  ownerUserID: string,
  name: string,
): Promise<Bookstore | null> {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const row = await db
    .select()
    .from(bookstores)
    .where(
      and(
        eq(bookstores.OwnerUserID, ownerUserID),
        eq(bookstores.IsActive, true),
        eq(bookstores.Name, trimmed),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return row ?? null;
}

export async function ensureBookstoreByName(params: {
  ownerUserID: string;
  name: string;
  address?: string;
  isOnline?: boolean;
}): Promise<Bookstore> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");

  await ensureBuiltinBookstores(params.ownerUserID);

  const existing = await db
    .select()
    .from(bookstores)
    .where(
      and(
        eq(bookstores.OwnerUserID, params.ownerUserID),
        eq(bookstores.IsActive, true),
        eq(bookstores.Name, name),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  if (existing) return existing;

  const isBuiltin = (BUILTIN_BOOKSTORE_NAMES as readonly string[]).includes(
    name,
  );
  return createBookstore({
    ownerUserID: params.ownerUserID,
    name,
    address: params.address,
    isOnline: params.isOnline,
    isBuiltin,
  });
}


export async function updateBookstoreFields(params: {
  ownerUserID: string;
  bookstoreID: string;
  notes?: string;
  address?: string;
  isOnline?: boolean;
  userRating?: number | null;
  photoPath?: string | null;
}): Promise<Bookstore> {
  const owned = await getOwnedBookstore(params.ownerUserID, params.bookstoreID);
  if (!owned) throw new Error("not_found");
  const now = new Date().toISOString();
  const next = {
    Notes:
      params.notes !== undefined ? params.notes.trim() : owned.Notes,
    Address:
      params.address !== undefined ? params.address.trim() : owned.Address,
    IsOnline:
      params.isOnline !== undefined ? params.isOnline : owned.IsOnline,
    UserRating:
      params.userRating !== undefined
        ? params.userRating
        : owned.UserRating,
    PhotoPath:
      params.photoPath !== undefined ? params.photoPath : owned.PhotoPath,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db
    .update(bookstores)
    .set(next)
    .where(eq(bookstores.BookstoreID, params.bookstoreID));
  return { ...owned, ...next };
}

export type BookstoreBookRow = {
  BookID: string;
  Title: string;
  Author: string;
  AcquiredDate: string;
  PurchasePriceAmount: number | null;
  PurchasePriceCurrency: string;
};

/** Owner's books grouped by the bookstore name recorded on each book. */
export async function listBooksByBookstore(
  ownerUserID: string,
): Promise<Record<string, BookstoreBookRow[]>> {
  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      Bookstore: books.Bookstore,
      AcquiredDate: books.AcquiredDate,
      PurchasePriceAmount: books.PurchasePriceAmount,
      PurchasePriceCurrency: books.PurchasePriceCurrency,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
      ),
    );
  const out: Record<string, BookstoreBookRow[]> = {};
  for (const r of rows) {
    const key = (r.Bookstore ?? "").trim();
    if (!key) continue;
    (out[key] ??= []).push({
      BookID: r.BookID,
      Title: r.Title,
      Author: r.Author,
      AcquiredDate: r.AcquiredDate ?? "",
      PurchasePriceAmount: r.PurchasePriceAmount ?? null,
      PurchasePriceCurrency: r.PurchasePriceCurrency || "IRR",
    });
  }
  return out;
}