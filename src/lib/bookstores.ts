import { randomUUID } from "node:crypto";
import { and, asc, eq, like, ne, sql } from "drizzle-orm";
import { BUILTIN_BOOKSTORE_NAMES } from "@/lib/catalogs/bookstores";
import { db } from "@/lib/db";
import {
  appMeta,
  books,
  bookstores,
  libraries,
  type Bookstore,
} from "@/lib/db/schema";
import {
  encodeNameKeys,
  escapeLike,
  nameKeysMatchQuery,
  normalizeNameKey,
} from "@/lib/name-key";
import {
  ensureSharedDirectory,
  getUserEntityData,
  setUserEntityData,
  userDataOrEmpty,
} from "@/lib/shared-directory";

function normalizeChannelFlags(input: {
  isOnline?: boolean;
  isInPerson?: boolean;
  fallbackOnline?: boolean;
  fallbackInPerson?: boolean;
}): { IsOnline: boolean; IsInPerson: boolean } {
  const online = input.isOnline ?? input.fallbackOnline ?? false;
  const inPerson = input.isInPerson ?? input.fallbackInPerson ?? true;
  if (!online && !inPerson) {
    // Keep at least one channel so a store stays classifiable.
    return { IsOnline: false, IsInPerson: true };
  }
  return { IsOnline: online, IsInPerson: inPerson };
}

/** One-time: map legacy exclusive IsOnline onto IsInPerson = !IsOnline. */
export async function backfillBookstoreChannelFlags(): Promise<void> {
  const key = "bookstore_is_in_person_v1";
  const existing = await db
    .select({ Value: appMeta.Value })
    .from(appMeta)
    .where(eq(appMeta.Key, key))
    .limit(1)
    .then((rows) => rows[0]);
  if (existing) return;
  await db.execute(
    sql`UPDATE "Bookstores" SET "IsInPerson" = NOT "IsOnline"`,
  );
  await db
    .insert(appMeta)
    .values({ Key: key, Value: "1" })
    .onConflictDoNothing();
}

export { BUILTIN_BOOKSTORE_NAMES };

/** A shared bookstore as seen by one user (own rating/notes applied). */
export type BookstoreView = Omit<
  Bookstore,
  "OwnerUserID" | "CreatedBy" | "ModifiedBy" | "NameKeys"
> & { CanEdit: boolean };

function toBookstoreView(
  row: Bookstore,
  viewerUserID: string,
  data: { UserRating: number | null; Notes: string },
): BookstoreView {
  const {
    OwnerUserID,
    CreatedBy: _createdBy,
    ModifiedBy: _modifiedBy,
    NameKeys: _nameKeys,
    ...rest
  } = row;
  void _createdBy;
  void _modifiedBy;
  void _nameKeys;
  return {
    ...rest,
    PhotoPath: row.PhotoPath ?? null,
    UserRating: data.UserRating,
    Notes: data.Notes,
    CanEdit: OwnerUserID === viewerUserID,
  };
}

async function findBookstoreRowByKey(
  key: string,
  excludeBookstoreID?: string,
): Promise<Bookstore | null> {
  if (!key) return null;
  return db
    .select()
    .from(bookstores)
    .where(
      and(
        eq(bookstores.IsActive, true),
        like(bookstores.NameKeys, `%|${escapeLike(key)}|%`),
        excludeBookstoreID
          ? ne(bookstores.BookstoreID, excludeBookstoreID)
          : undefined,
      ),
    )
    .orderBy(asc(bookstores.CreatedDateTime), asc(bookstores.BookstoreID))
    .limit(1)
    .then((rows) => rows[0] ?? null);
}

async function createBookstoreRow(
  creatorUserID: string,
  params: {
    name: string;
    address?: string;
    isOnline?: boolean;
    isInPerson?: boolean;
    isBuiltin?: boolean;
  },
): Promise<Bookstore> {
  const channels = normalizeChannelFlags({
    isOnline: params.isOnline,
    isInPerson: params.isInPerson,
    fallbackOnline: false,
    fallbackInPerson: true,
  });
  const now = new Date().toISOString();
  const row: Bookstore = {
    BookstoreID: randomUUID(),
    OwnerUserID: creatorUserID,
    Name: params.name,
    NameKeys: encodeNameKeys([normalizeNameKey(params.name)]),
    Notes: "",
    PhotoPath: null,
    Address: (params.address ?? "").trim(),
    IsOnline: channels.IsOnline,
    IsInPerson: channels.IsInPerson,
    UserRating: null,
    IsBuiltin: params.isBuiltin ?? false,
    IsActive: true,
    CreatedBy: creatorUserID,
    CreatedDateTime: now,
    ModifiedBy: creatorUserID,
    ModifiedDateTime: now,
  };
  await db.insert(bookstores).values(row);
  return row;
}

/** Seed the built-in purchase sources once for everyone. */
export async function ensureBuiltinBookstores(
  actorUserID: string,
): Promise<void> {
  await ensureSharedDirectory();
  await backfillBookstoreChannelFlags();
  const existing = await db
    .select({ Name: bookstores.Name })
    .from(bookstores)
    .where(eq(bookstores.IsActive, true));
  const have = new Set(existing.map((r) => normalizeNameKey(r.Name)));
  for (const name of BUILTIN_BOOKSTORE_NAMES) {
    if (have.has(normalizeNameKey(name))) continue;
    await createBookstoreRow(actorUserID, { name, isBuiltin: true });
  }
}

export async function listBookstoresForUser(
  viewerUserID: string,
  query?: string,
): Promise<BookstoreView[]> {
  await ensureBuiltinBookstores(viewerUserID);

  let rows = await db
    .select()
    .from(bookstores)
    .where(eq(bookstores.IsActive, true))
    .orderBy(asc(bookstores.Name));
  if (query?.trim()) {
    const q = query.trim();
    rows = rows.filter((r) => nameKeysMatchQuery(r.NameKeys, q));
  }

  const userData = await getUserEntityData(viewerUserID, "bookstore");
  const builtin = new Set<string>(
    BUILTIN_BOOKSTORE_NAMES.map((n) => normalizeNameKey(n)),
  );
  return rows
    .map((r) =>
      toBookstoreView(
        r,
        viewerUserID,
        userDataOrEmpty(userData, r.BookstoreID),
      ),
    )
    .sort((a, b) => {
      const aB = builtin.has(normalizeNameKey(a.Name)) ? 0 : 1;
      const bB = builtin.has(normalizeNameKey(b.Name)) ? 0 : 1;
      if (aB !== bB) return aB - bB;
      return a.Name.localeCompare(b.Name, "fa");
    });
}

/** Active bookstore created by this user (the only one allowed to edit it). */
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

/** Shared bookstore by normalized name, with the viewer's own rating/notes. */
export async function findBookstoreByName(
  viewerUserID: string,
  name: string,
): Promise<BookstoreView | null> {
  const key = normalizeNameKey(name);
  if (!key) return null;
  await ensureSharedDirectory();
  const row = await findBookstoreRowByKey(key);
  if (!row) return null;
  const data = userDataOrEmpty(
    await getUserEntityData(viewerUserID, "bookstore", [row.BookstoreID]),
    row.BookstoreID,
  );
  return toBookstoreView(row, viewerUserID, data);
}

/**
 * Reuse the shared bookstore with this (normalized) name, or create it.
 * The oldest record wins if two users create the same bookstore at once.
 */
export async function ensureBookstoreByNameDetailed(params: {
  actorUserID: string;
  name: string;
  address?: string;
  isOnline?: boolean;
  isInPerson?: boolean;
}): Promise<{ bookstore: Bookstore; created: boolean }> {
  const name = params.name.trim().replace(/\s+/g, " ");
  if (!name) throw new Error("name_required");
  const key = normalizeNameKey(name);
  if (!key) throw new Error("name_required");

  await ensureBuiltinBookstores(params.actorUserID);

  const existing = await findBookstoreRowByKey(key);
  if (existing) return { bookstore: existing, created: false };

  const bookstore = await createBookstoreRow(params.actorUserID, {
    name,
    address: params.address,
    isOnline: params.isOnline,
    isInPerson: params.isInPerson,
    isBuiltin: (BUILTIN_BOOKSTORE_NAMES as readonly string[]).includes(name),
  });
  const winner = await findBookstoreRowByKey(key);
  if (winner && winner.BookstoreID !== bookstore.BookstoreID) {
    await db
      .update(bookstores)
      .set({
        IsActive: false,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: new Date().toISOString(),
      })
      .where(eq(bookstores.BookstoreID, bookstore.BookstoreID));
    return { bookstore: winner, created: false };
  }
  return { bookstore, created: true };
}

export async function ensureBookstoreByName(params: {
  ownerUserID: string;
  name: string;
  address?: string;
  isOnline?: boolean;
  isInPerson?: boolean;
}): Promise<Bookstore> {
  const { bookstore } = await ensureBookstoreByNameDetailed({
    actorUserID: params.ownerUserID,
    name: params.name,
    address: params.address,
    isOnline: params.isOnline,
    isInPerson: params.isInPerson,
  });
  return bookstore;
}

export async function updateBookstoreFields(params: {
  ownerUserID: string;
  bookstoreID: string;
  notes?: string;
  address?: string;
  isOnline?: boolean;
  isInPerson?: boolean;
  userRating?: number | null;
  photoPath?: string | null;
}): Promise<BookstoreView> {
  await ensureSharedDirectory();
  const actor = params.ownerUserID;
  const existing = await db
    .select()
    .from(bookstores)
    .where(
      and(
        eq(bookstores.BookstoreID, params.bookstoreID),
        eq(bookstores.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (!existing) throw new Error("not_found");

  const channels = normalizeChannelFlags({
    isOnline: params.isOnline,
    isInPerson: params.isInPerson,
    fallbackOnline: existing.IsOnline,
    fallbackInPerson: existing.IsInPerson ?? true,
  });
  // When neither flag was sent, keep the existing pair as-is.
  const nextOnline =
    params.isOnline === undefined && params.isInPerson === undefined
      ? existing.IsOnline
      : channels.IsOnline;
  const nextInPerson =
    params.isOnline === undefined && params.isInPerson === undefined
      ? (existing.IsInPerson ?? true)
      : channels.IsInPerson;

  const core = {
    Address:
      params.address !== undefined
        ? params.address.trim()
        : existing.Address,
    IsOnline: nextOnline,
    IsInPerson: nextInPerson,
    PhotoPath:
      params.photoPath !== undefined ? params.photoPath : existing.PhotoPath,
  };
  const coreChanged =
    core.Address !== existing.Address ||
    core.IsOnline !== existing.IsOnline ||
    core.IsInPerson !== (existing.IsInPerson ?? true) ||
    core.PhotoPath !== existing.PhotoPath;
  if (coreChanged && existing.OwnerUserID !== actor) {
    throw new Error("shared_readonly");
  }

  let row: Bookstore = existing;
  if (coreChanged) {
    const next = {
      ...core,
      ModifiedBy: actor,
      ModifiedDateTime: new Date().toISOString(),
    };
    await db
      .update(bookstores)
      .set(next)
      .where(eq(bookstores.BookstoreID, params.bookstoreID));
    row = { ...existing, ...next };
  }

  const personalChanged =
    params.notes !== undefined || params.userRating !== undefined;
  const data = personalChanged
    ? await setUserEntityData({
        userID: actor,
        kind: "bookstore",
        entityID: existing.BookstoreID,
        notes: params.notes,
        userRating: params.userRating,
      })
    : userDataOrEmpty(
        await getUserEntityData(actor, "bookstore", [existing.BookstoreID]),
        existing.BookstoreID,
      );
  return toBookstoreView(row, actor, data);
}

export type BookstoreBookRow = {
  BookID: string;
  Title: string;
  Author: string;
  AcquiredDate: string;
  PurchasePriceAmount: number | null;
  PurchasePriceCurrency: string;
};

/**
 * The viewer's own books grouped by shared bookstore (keyed by the shared
 * record's name; books naming it with different spelling land in the same group).
 */
export async function listBooksByBookstore(
  viewerUserID: string,
): Promise<Record<string, BookstoreBookRow[]>> {
  const [rows, stores] = await Promise.all([
    db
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
          eq(libraries.OwnerUserID, viewerUserID),
        ),
      ),
    db
      .select({ Name: bookstores.Name })
      .from(bookstores)
      .where(eq(bookstores.IsActive, true))
      .orderBy(asc(bookstores.CreatedDateTime)),
  ]);

  const canonical = new Map<string, string>();
  for (const s of stores) {
    const key = normalizeNameKey(s.Name);
    if (key && !canonical.has(key)) canonical.set(key, s.Name);
  }

  const out: Record<string, BookstoreBookRow[]> = {};
  for (const r of rows) {
    const typed = (r.Bookstore ?? "").trim();
    if (!typed) continue;
    const key = canonical.get(normalizeNameKey(typed)) ?? typed;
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
