import { randomUUID } from "node:crypto";
import { and, asc, eq, like, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, libraries, publishers, type Publisher } from "@/lib/db/schema";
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
import {
  normalizeCatalogWorks,
  serializeCatalogWorks,
} from "@/lib/catalogs/catalog-works";
import { workIdentityKey } from "@/lib/work-identity";

export type PublisherBookLink = {
  BookID: string;
  Title: string;
  Publisher: string;
  Translator: string;
};

/** A shared publisher as seen by one user (own rating/notes applied). */
export type PublisherView = Omit<
  Publisher,
  "OwnerUserID" | "CreatedBy" | "ModifiedBy" | "NameKeys"
> & { CanEdit: boolean };

export type PublisherDirectoryItem = PublisherView & { BookCount: number };

function toPublisherView(
  row: Publisher,
  viewerUserID: string,
  data: { UserRating: number | null; Notes: string },
): PublisherView {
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

/** Active publisher created by this user (the only one allowed to edit it). */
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

async function getSharedPublisher(
  publisherID: string,
): Promise<Publisher | null> {
  return db
    .select()
    .from(publishers)
    .where(
      and(
        eq(publishers.PublisherID, publisherID),
        eq(publishers.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0] ?? null);
}

/** The viewer's own books published by this shared publisher. */
export async function listBooksForPublisher(
  viewerUserID: string,
  publisherID: string,
): Promise<PublisherBookLink[]> {
  const pub = await getSharedPublisher(publisherID);
  if (!pub) throw new Error("not_found");

  const key = normalizeNameKey(pub.Name);
  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      ISBN: books.ISBN,
      Publisher: books.Publisher,
      Translator: books.Translator,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.OwnerUserID, viewerUserID),
      ),
    )
    .orderBy(asc(books.Title));

  const seen = new Set<string>();
  const out: PublisherBookLink[] = [];
  for (const r of rows) {
    if (normalizeNameKey(r.Publisher) !== key) continue;
    const identity = workIdentityKey({
      title: r.Title,
      author: r.Author,
      isbn: r.ISBN,
    });
    if (seen.has(identity)) continue;
    seen.add(identity);
    out.push({
      BookID: r.BookID,
      Title: r.Title,
      Publisher: r.Publisher ?? "",
      Translator: r.Translator ?? "",
    });
  }
  return out;
}

export async function listPublishersForUser(
  viewerUserID: string,
  query?: string,
): Promise<PublisherDirectoryItem[]> {
  await ensureSharedDirectory();

  let rows = await db
    .select()
    .from(publishers)
    .where(eq(publishers.IsActive, true))
    .orderBy(asc(publishers.Name));
  if (query?.trim()) {
    const q = query.trim();
    rows = rows.filter((r) => nameKeysMatchQuery(r.NameKeys, q));
  }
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
        eq(libraries.OwnerUserID, viewerUserID),
      ),
    );

  const byKey = new Map<string, string>();
  for (const r of rows) {
    const key = normalizeNameKey(r.Name);
    if (key && !byKey.has(key)) byKey.set(key, r.PublisherID);
  }
  const counts = new Map<string, Set<string>>();
  for (const row of rows) counts.set(row.PublisherID, new Set());
  for (const book of bookRows) {
    const id = byKey.get(normalizeNameKey(book.Publisher));
    if (!id) continue;
    counts.get(id)?.add(
      workIdentityKey({
        title: book.Title,
        author: book.Author,
        isbn: book.ISBN,
      }),
    );
  }

  const userData = await getUserEntityData(viewerUserID, "publisher");
  return rows.map((r) => ({
    ...toPublisherView(
      r,
      viewerUserID,
      userDataOrEmpty(userData, r.PublisherID),
    ),
    BookCount: counts.get(r.PublisherID)?.size ?? 0,
  }));
}

async function findPublisherRowByKey(
  key: string,
  excludePublisherID?: string,
): Promise<Publisher | null> {
  if (!key) return null;
  return db
    .select()
    .from(publishers)
    .where(
      and(
        eq(publishers.IsActive, true),
        like(publishers.NameKeys, `%|${escapeLike(key)}|%`),
        excludePublisherID
          ? ne(publishers.PublisherID, excludePublisherID)
          : undefined,
      ),
    )
    .orderBy(asc(publishers.CreatedDateTime), asc(publishers.PublisherID))
    .limit(1)
    .then((rows) => rows[0] ?? null);
}

async function createPublisherRow(
  creatorUserID: string,
  name: string,
  photoPath?: string | null,
): Promise<Publisher> {
  const now = new Date().toISOString();
  const row: Publisher = {
    PublisherID: randomUUID(),
    OwnerUserID: creatorUserID,
    Name: name,
    NameKeys: encodeNameKeys([normalizeNameKey(name)]),
    Notes: "",
    RelatedLinks: "[]",
    Works: "[]",
    PhotoPath: photoPath ?? null,
    UserRating: null,
    IsActive: true,
    CreatedBy: creatorUserID,
    CreatedDateTime: now,
    ModifiedBy: creatorUserID,
    ModifiedDateTime: now,
  };
  await db.insert(publishers).values(row);
  return row;
}

/**
 * Reuse the shared publisher with this (normalized) name, or create it.
 * The oldest record wins if two users create the same publisher at once.
 */
export async function ensurePublisherByNameDetailed(params: {
  actorUserID: string;
  name: string;
}): Promise<{ publisher: Publisher; created: boolean }> {
  const name = params.name.trim().replace(/\s+/g, " ");
  if (!name) throw new Error("name_required");
  const key = normalizeNameKey(name);
  if (!key) throw new Error("name_required");

  await ensureSharedDirectory();
  const existing = await findPublisherRowByKey(key);
  if (existing) return { publisher: existing, created: false };

  const publisher = await createPublisherRow(params.actorUserID, name);
  const winner = await findPublisherRowByKey(key);
  if (winner && winner.PublisherID !== publisher.PublisherID) {
    await db
      .update(publishers)
      .set({
        IsActive: false,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: new Date().toISOString(),
      })
      .where(eq(publishers.PublisherID, publisher.PublisherID));
    return { publisher: winner, created: false };
  }
  return { publisher, created: true };
}

export async function ensurePublisherByName(params: {
  ownerUserID: string;
  name: string;
}): Promise<Publisher> {
  const { publisher } = await ensurePublisherByNameDetailed({
    actorUserID: params.ownerUserID,
    name: params.name,
  });
  return publisher;
}

/** Shared publisher by normalized name, with the viewer's own rating/notes. */
export async function findPublisherByName(
  viewerUserID: string,
  name: string,
): Promise<PublisherView | null> {
  const key = normalizeNameKey(name);
  if (!key) return null;
  await ensureSharedDirectory();
  const row = await findPublisherRowByKey(key);
  if (!row) return null;
  const data = userDataOrEmpty(
    await getUserEntityData(viewerUserID, "publisher", [row.PublisherID]),
    row.PublisherID,
  );
  return toPublisherView(row, viewerUserID, data);
}

export async function updatePublisher(params: {
  ownerUserID: string;
  publisherID: string;
  name?: string;
  notes?: string;
  photoPath?: string | null;
  userRating?: number | null;
  works?: unknown;
  /** When true, admins may edit shared publisher core fields. */
  adminForce?: boolean;
}): Promise<PublisherView> {
  await ensureSharedDirectory();
  const actor = params.ownerUserID;
  const existing = await getSharedPublisher(params.publisherID);
  if (!existing) throw new Error("not_found");

  const name =
    params.name !== undefined
      ? params.name.trim().replace(/\s+/g, " ")
      : existing.Name;
  if (!name) throw new Error("name_required");
  const photoPath =
    params.photoPath !== undefined ? params.photoPath : existing.PhotoPath;
  const works =
    params.works !== undefined
      ? serializeCatalogWorks(normalizeCatalogWorks(params.works))
      : existing.Works;

  const coreChanged =
    name !== existing.Name ||
    photoPath !== existing.PhotoPath ||
    works !== existing.Works;
  if (
    coreChanged &&
    existing.OwnerUserID !== actor &&
    !params.adminForce
  ) {
    throw new Error("shared_readonly");
  }

  let row: Publisher = existing;
  if (coreChanged) {
    const key = normalizeNameKey(name);
    if (!key) throw new Error("name_required");
    const clash = await findPublisherRowByKey(key, existing.PublisherID);
    if (clash) throw new Error("duplicate_name");
    const next = {
      Name: name,
      NameKeys: encodeNameKeys([key]),
      PhotoPath: photoPath,
      Works: works,
      ModifiedBy: actor,
      ModifiedDateTime: new Date().toISOString(),
    };
    await db
      .update(publishers)
      .set(next)
      .where(eq(publishers.PublisherID, params.publisherID));
    row = { ...existing, ...next };
  }

  const personalChanged =
    params.notes !== undefined || params.userRating !== undefined;
  const data = personalChanged
    ? await setUserEntityData({
        userID: actor,
        kind: "publisher",
        entityID: existing.PublisherID,
        notes: params.notes,
        userRating: params.userRating,
      })
    : userDataOrEmpty(
        await getUserEntityData(actor, "publisher", [existing.PublisherID]),
        existing.PublisherID,
      );
  return toPublisherView(row, actor, data);
}

async function publisherUsedByOthers(
  actor: string,
  publisher: Publisher,
): Promise<boolean> {
  const key = normalizeNameKey(publisher.Name);
  const rows = await db
    .selectDistinct({ Publisher: books.Publisher })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        ne(libraries.OwnerUserID, actor),
      ),
    );
  return rows.some((r) => normalizeNameKey(r.Publisher) === key);
}

/** Creator-only; refused while other users' books still use the publisher. */
export async function softDeletePublisher(
  ownerUserID: string,
  publisherID: string,
): Promise<void> {
  const existing = await getSharedPublisher(publisherID);
  if (!existing) return;
  if (existing.OwnerUserID !== ownerUserID) throw new Error("shared_readonly");
  if (await publisherUsedByOthers(ownerUserID, existing)) {
    throw new Error("in_use_by_others");
  }
  await db
    .update(publishers)
    .set({
      IsActive: false,
      ModifiedBy: ownerUserID,
      ModifiedDateTime: new Date().toISOString(),
    })
    .where(eq(publishers.PublisherID, publisherID));
}
