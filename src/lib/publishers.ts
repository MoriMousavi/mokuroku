import { randomUUID } from "node:crypto";
import { and, asc, eq, ilike } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, libraries, publishers, type Publisher } from "@/lib/db/schema";
import { workIdentityKey } from "@/lib/work-identity";

export type PublisherBookLink = {
  BookID: string;
  Title: string;
  Author: string;
};

export type PublisherDirectoryItem = Publisher & { BookCount: number };

export async function getOwnedPublisher(
  ownerUserID: string,
  publisherID: string,
): Promise<Publisher | null> {
  return db
    .select()
    .from(publishers)
    .where(
      and(
        eq(publishers.PublisherID, publisherID),
        eq(publishers.OwnerUserID, ownerUserID),
        eq(publishers.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0] ?? null);
}

export async function listBooksForPublisher(
  ownerUserID: string,
  publisherID: string,
): Promise<PublisherBookLink[]> {
  const pub = await getOwnedPublisher(ownerUserID, publisherID);
  if (!pub) throw new Error("not_found");

  const name = pub.Name.trim();
  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      ISBN: books.ISBN,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
        eq(books.Publisher, name),
      ),
    )
    .orderBy(asc(books.Title));

  const seen = new Set<string>();
  const out: PublisherBookLink[] = [];
  for (const r of rows) {
    const key = workIdentityKey({
      title: r.Title,
      author: r.Author,
      isbn: r.ISBN,
    });
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      BookID: r.BookID,
      Title: r.Title,
      Author: r.Author ?? "",
    });
  }
  return out;
}

export async function listPublishersForUser(
  ownerUserID: string,
  query?: string,
): Promise<PublisherDirectoryItem[]> {
  const clauses = [
    eq(publishers.OwnerUserID, ownerUserID),
    eq(publishers.IsActive, true),
  ];
  if (query?.trim()) {
    clauses.push(ilike(publishers.Name, `%${query.trim()}%`));
  }
  const rows = await db
    .select()
    .from(publishers)
    .where(and(...clauses))
    .orderBy(asc(publishers.Name));

  if (rows.length === 0) return [];

  const bookRows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      ISBN: books.ISBN,
      Publisher: books.Publisher,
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

  const byName = new Map(rows.map((r) => [r.Name.trim(), r.PublisherID]));
  const counts = new Map<string, Set<string>>();
  for (const row of rows) counts.set(row.PublisherID, new Set());
  for (const book of bookRows) {
    const id = byName.get((book.Publisher ?? "").trim());
    if (!id) continue;
    counts.get(id)?.add(
      workIdentityKey({
        title: book.Title,
        author: book.Author,
        isbn: book.ISBN,
      }),
    );
  }

  return rows.map((r) => ({
    ...r,
    PhotoPath: r.PhotoPath ?? null,
    BookCount: counts.get(r.PublisherID)?.size ?? 0,
  }));
}

export async function createPublisher(params: {
  ownerUserID: string;
  name: string;
  notes?: string;
  photoPath?: string | null;
  userRating?: number | null;
}): Promise<Publisher> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");
  const now = new Date().toISOString();
  const row: Publisher = {
    PublisherID: randomUUID(),
    OwnerUserID: params.ownerUserID,
    Name: name,
    Notes: (params.notes ?? "").trim(),
    PhotoPath: params.photoPath ?? null,
    UserRating: params.userRating ?? null,
    IsActive: true,
    CreatedBy: params.ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db.insert(publishers).values(row);
  return row;
}

export async function ensurePublisherByName(params: {
  ownerUserID: string;
  name: string;
}): Promise<Publisher> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");

  const existing = await db
    .select()
    .from(publishers)
    .where(
      and(
        eq(publishers.OwnerUserID, params.ownerUserID),
        eq(publishers.IsActive, true),
        eq(publishers.Name, name),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  if (existing) return existing;

  return createPublisher({
    ownerUserID: params.ownerUserID,
    name,
  });
}

export async function findPublisherByName(
  ownerUserID: string,
  name: string,
): Promise<Publisher | null> {
  const trimmed = name.trim();
  if (!trimmed) return null;
  return db
    .select()
    .from(publishers)
    .where(
      and(
        eq(publishers.OwnerUserID, ownerUserID),
        eq(publishers.IsActive, true),
        eq(publishers.Name, trimmed),
      ),
    )
    .limit(1)
    .then((rows) => rows[0] ?? null);
}

export async function updatePublisher(params: {
  ownerUserID: string;
  publisherID: string;
  name?: string;
  notes?: string;
  photoPath?: string | null;
  userRating?: number | null;
}): Promise<Publisher> {
  const existing = await db
    .select()
    .from(publishers)
    .where(
      and(
        eq(publishers.PublisherID, params.publisherID),
        eq(publishers.OwnerUserID, params.ownerUserID),
        eq(publishers.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (!existing) throw new Error("not_found");
  const name =
    params.name !== undefined ? params.name.trim() : existing.Name;
  if (!name) throw new Error("name_required");
  const now = new Date().toISOString();
  const next = {
    Name: name,
    Notes:
      params.notes !== undefined ? params.notes.trim() : existing.Notes,
    PhotoPath:
      params.photoPath !== undefined
        ? params.photoPath
        : existing.PhotoPath,
    UserRating:
      params.userRating !== undefined
        ? params.userRating
        : existing.UserRating,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db
    .update(publishers)
    .set(next)
    .where(eq(publishers.PublisherID, params.publisherID));
  return { ...existing, ...next };
}

export async function softDeletePublisher(
  ownerUserID: string,
  publisherID: string,
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .update(publishers)
    .set({
      IsActive: false,
      ModifiedBy: ownerUserID,
      ModifiedDateTime: now,
    })
    .where(
      and(
        eq(publishers.PublisherID, publisherID),
        eq(publishers.OwnerUserID, ownerUserID),
        eq(publishers.IsActive, true),
      ),
    );
}
