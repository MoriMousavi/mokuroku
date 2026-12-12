import { randomUUID } from "node:crypto";
import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookGenres,
  books,
  genreGroups,
  genres,
  libraries,
  type Genre,
  type GenreGroup,
} from "@/lib/db/schema";
import {
  GENRE_SEED_GROUPS,
  LEGACY_GENRE_KEY_TO_ID,
} from "@/lib/catalogs/genre-seed";
import {
  parseStringList,
  serializeStringList,
} from "@/lib/catalogs/book-catalogs";

export type GenreRow = Genre & {
  GroupTitle: string;
  BookCount: number;
};

export type GenreGroupWithGenres = GenreGroup & {
  Genres: GenreRow[];
};

export type BookGenreRef = {
  GenreID: string;
  Title: string;
  GenreGroupID: string;
  GroupTitle: string;
  IsActive: boolean;
};

let seedReady: Promise<void> | null = null;

/** Idempotent seed of built-in genre groups + genres. */
export function ensureGenreCatalog(): Promise<void> {
  seedReady ??= (async () => {
    const now = new Date().toISOString();
    for (let gi = 0; gi < GENRE_SEED_GROUPS.length; gi++) {
      const group = GENRE_SEED_GROUPS[gi]!;
      const existingGroup = await db
        .select({ GenreGroupID: genreGroups.GenreGroupID })
        .from(genreGroups)
        .where(eq(genreGroups.GenreGroupID, group.GenreGroupID))
        .limit(1)
        .then((rows) => rows[0]);

      if (!existingGroup) {
        await db.insert(genreGroups).values({
          GenreGroupID: group.GenreGroupID,
          Title: group.Title,
          Description: group.Description ?? "",
          SortOrder: gi,
          IsActive: true,
          CreatedBy: "seed",
          CreatedDateTime: now,
          ModifiedBy: "seed",
          ModifiedDateTime: now,
        });
      }

      for (let i = 0; i < group.genres.length; i++) {
        const g = group.genres[i]!;
        const existing = await db
          .select({ GenreID: genres.GenreID })
          .from(genres)
          .where(eq(genres.GenreID, g.GenreID))
          .limit(1)
          .then((rows) => rows[0]);
        if (existing) continue;
        await db.insert(genres).values({
          GenreID: g.GenreID,
          GenreGroupID: group.GenreGroupID,
          Title: g.Title,
          Description: g.Description ?? "",
          SortOrder: i,
          IsActive: true,
          CreatedBy: "seed",
          CreatedDateTime: now,
          ModifiedBy: "seed",
          ModifiedDateTime: now,
        });
      }
    }
  })().catch((err) => {
    seedReady = null;
    throw err;
  });
  return seedReady;
}

async function genreBookCounts(
  genreIDs: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (genreIDs.length === 0) return map;
  const rows = await db
    .select({
      GenreID: bookGenres.GenreID,
      Count: count(),
    })
    .from(bookGenres)
    .where(inArray(bookGenres.GenreID, genreIDs))
    .groupBy(bookGenres.GenreID);
  for (const row of rows) map.set(row.GenreID, Number(row.Count));
  return map;
}

/** Full catalog for admin / pickers. */
export async function listGenreCatalog(options?: {
  includeInactive?: boolean;
}): Promise<GenreGroupWithGenres[]> {
  await ensureGenreCatalog();
  const includeInactive = !!options?.includeInactive;

  const groupRows = includeInactive
    ? await db
        .select()
        .from(genreGroups)
        .orderBy(asc(genreGroups.SortOrder), asc(genreGroups.Title))
    : await db
        .select()
        .from(genreGroups)
        .where(eq(genreGroups.IsActive, true))
        .orderBy(asc(genreGroups.SortOrder), asc(genreGroups.Title));

  const genreRows = includeInactive
    ? await db
        .select()
        .from(genres)
        .orderBy(asc(genres.SortOrder), asc(genres.Title))
    : await db
        .select()
        .from(genres)
        .where(eq(genres.IsActive, true))
        .orderBy(asc(genres.SortOrder), asc(genres.Title));

  const counts = await genreBookCounts(genreRows.map((g) => g.GenreID));
  const byGroup = new Map<string, GenreRow[]>();
  for (const g of genreRows) {
    const list = byGroup.get(g.GenreGroupID) ?? [];
    const groupTitle =
      groupRows.find((gr) => gr.GenreGroupID === g.GenreGroupID)?.Title ?? "";
    list.push({
      ...g,
      GroupTitle: groupTitle,
      BookCount: counts.get(g.GenreID) ?? 0,
    });
    byGroup.set(g.GenreGroupID, list);
  }

  return groupRows.map((gr) => ({
    ...gr,
    Genres: byGroup.get(gr.GenreGroupID) ?? [],
  }));
}

export async function createGenreGroup(params: {
  actorUserID: string;
  title: string;
  description?: string;
  isActive?: boolean;
}): Promise<GenreGroup> {
  await ensureGenreCatalog();
  const title = params.title.trim();
  if (!title) throw new Error("title_required");
  const now = new Date().toISOString();
  const maxSort = await db
    .select({
      max: sql<number>`coalesce(max(${genreGroups.SortOrder}), -1)`,
    })
    .from(genreGroups)
    .then((rows) => Number(rows[0]?.max ?? -1));

  const row = {
    GenreGroupID: randomUUID(),
    Title: title,
    Description: (params.description ?? "").trim(),
    SortOrder: maxSort + 1,
    IsActive: params.isActive !== false,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  };
  await db.insert(genreGroups).values(row);
  return row;
}

export async function updateGenreGroup(params: {
  actorUserID: string;
  genreGroupID: string;
  title?: string;
  description?: string;
  isActive?: boolean;
  sortOrder?: number;
}): Promise<GenreGroup> {
  await ensureGenreCatalog();
  const existing = await db
    .select()
    .from(genreGroups)
    .where(eq(genreGroups.GenreGroupID, params.genreGroupID))
    .limit(1)
    .then((rows) => rows[0]);
  if (!existing) throw new Error("not_found");

  const now = new Date().toISOString();
  const next = {
    Title:
      params.title !== undefined ? params.title.trim() || existing.Title : existing.Title,
    Description:
      params.description !== undefined
        ? params.description.trim()
        : existing.Description,
    IsActive:
      params.isActive !== undefined ? !!params.isActive : existing.IsActive,
    SortOrder:
      params.sortOrder !== undefined ? params.sortOrder : existing.SortOrder,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  };
  if (!next.Title) throw new Error("title_required");
  await db
    .update(genreGroups)
    .set(next)
    .where(eq(genreGroups.GenreGroupID, params.genreGroupID));
  return { ...existing, ...next };
}

export async function createGenre(params: {
  actorUserID: string;
  genreGroupID: string;
  title: string;
  description?: string;
  isActive?: boolean;
}): Promise<Genre> {
  await ensureGenreCatalog();
  const title = params.title.trim();
  if (!title) throw new Error("title_required");
  const group = await db
    .select({ GenreGroupID: genreGroups.GenreGroupID })
    .from(genreGroups)
    .where(eq(genreGroups.GenreGroupID, params.genreGroupID))
    .limit(1)
    .then((rows) => rows[0]);
  if (!group) throw new Error("group_not_found");

  const now = new Date().toISOString();
  const maxSort = await db
    .select({
      max: sql<number>`coalesce(max(${genres.SortOrder}), -1)`,
    })
    .from(genres)
    .where(eq(genres.GenreGroupID, params.genreGroupID))
    .then((rows) => Number(rows[0]?.max ?? -1));

  const row = {
    GenreID: randomUUID(),
    GenreGroupID: params.genreGroupID,
    Title: title,
    Description: (params.description ?? "").trim(),
    SortOrder: maxSort + 1,
    IsActive: params.isActive !== false,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  };
  await db.insert(genres).values(row);
  return row;
}

export async function updateGenre(params: {
  actorUserID: string;
  genreID: string;
  title?: string;
  description?: string;
  genreGroupID?: string;
  isActive?: boolean;
  sortOrder?: number;
}): Promise<Genre> {
  await ensureGenreCatalog();
  const existing = await db
    .select()
    .from(genres)
    .where(eq(genres.GenreID, params.genreID))
    .limit(1)
    .then((rows) => rows[0]);
  if (!existing) throw new Error("not_found");

  let nextGroupID = existing.GenreGroupID;
  if (params.genreGroupID !== undefined) {
    const group = await db
      .select({ GenreGroupID: genreGroups.GenreGroupID })
      .from(genreGroups)
      .where(eq(genreGroups.GenreGroupID, params.genreGroupID))
      .limit(1)
      .then((rows) => rows[0]);
    if (!group) throw new Error("group_not_found");
    nextGroupID = params.genreGroupID;
  }

  if (params.isActive === false) {
    // Deactivate only — hard delete is refused when books use the genre.
    // (Callers that want delete should check BookCount separately.)
  }

  const now = new Date().toISOString();
  const next = {
    Title:
      params.title !== undefined
        ? params.title.trim() || existing.Title
        : existing.Title,
    Description:
      params.description !== undefined
        ? params.description.trim()
        : existing.Description,
    GenreGroupID: nextGroupID,
    IsActive:
      params.isActive !== undefined ? !!params.isActive : existing.IsActive,
    SortOrder:
      params.sortOrder !== undefined ? params.sortOrder : existing.SortOrder,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  };
  if (!next.Title) throw new Error("title_required");
  await db.update(genres).set(next).where(eq(genres.GenreID, params.genreID));
  return { ...existing, ...next };
}

/** Soft-delete attempt: refuses when books still use the genre. */
export async function deactivateOrRefuseGenre(params: {
  actorUserID: string;
  genreID: string;
}): Promise<{ deactivated: boolean; bookCount: number }> {
  const counts = await genreBookCounts([params.genreID]);
  const bookCount = counts.get(params.genreID) ?? 0;
  if (bookCount > 0) {
    await updateGenre({
      actorUserID: params.actorUserID,
      genreID: params.genreID,
      isActive: false,
    });
    return { deactivated: true, bookCount };
  }
  await updateGenre({
    actorUserID: params.actorUserID,
    genreID: params.genreID,
    isActive: false,
  });
  return { deactivated: true, bookCount: 0 };
}

export async function listBookGenreRefs(
  bookID: string,
): Promise<BookGenreRef[]> {
  await ensureGenreCatalog();
  const rows = await db
    .select({
      GenreID: genres.GenreID,
      Title: genres.Title,
      GenreGroupID: genres.GenreGroupID,
      GroupTitle: genreGroups.Title,
      IsActive: genres.IsActive,
      SortOrder: bookGenres.SortOrder,
    })
    .from(bookGenres)
    .innerJoin(genres, eq(bookGenres.GenreID, genres.GenreID))
    .innerJoin(
      genreGroups,
      eq(genres.GenreGroupID, genreGroups.GenreGroupID),
    )
    .where(eq(bookGenres.BookID, bookID))
    .orderBy(asc(bookGenres.SortOrder), asc(genres.Title));

  return rows.map((r) => ({
    GenreID: r.GenreID,
    Title: r.Title,
    GenreGroupID: r.GenreGroupID,
    GroupTitle: r.GroupTitle,
    IsActive: !!r.IsActive,
  }));
}

async function resolveGenreIDs(rawIDs: string[]): Promise<Genre[]> {
  const unique = [...new Set(rawIDs.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return [];
  const rows = await db
    .select()
    .from(genres)
    .where(inArray(genres.GenreID, unique));
  const byID = new Map(rows.map((r) => [r.GenreID, r]));
  return unique.map((id) => byID.get(id)).filter((r): r is Genre => !!r);
}

/**
 * Resolve legacy GenresJson tokens (catalog keys or free titles) to Genre rows.
 * Prefers exact GenreID, then legacy key map, then Title match (active first).
 */
export async function resolveLegacyGenreTokens(
  tokens: string[],
): Promise<Genre[]> {
  await ensureGenreCatalog();
  const cleaned = [
    ...new Set(tokens.map((t) => t.trim()).filter(Boolean)),
  ].slice(0, 40);
  if (cleaned.length === 0) return [];

  const all = await db.select().from(genres);
  const byID = new Map(all.map((g) => [g.GenreID, g]));
  const byTitle = new Map<string, Genre[]>();
  for (const g of all) {
    const key = g.Title.trim();
    const list = byTitle.get(key) ?? [];
    list.push(g);
    byTitle.set(key, list);
  }

  const resolved: Genre[] = [];
  const seen = new Set<string>();
  for (const token of cleaned) {
    let hit: Genre | undefined = byID.get(token);
    if (!hit) {
      const mapped = LEGACY_GENRE_KEY_TO_ID[token];
      if (mapped) hit = byID.get(mapped);
    }
    if (!hit) {
      const candidates = byTitle.get(token) ?? [];
      hit =
        candidates.find((c) => c.IsActive) ??
        candidates[0];
    }
    if (hit && !seen.has(hit.GenreID)) {
      seen.add(hit.GenreID);
      resolved.push(hit);
    }
  }
  return resolved;
}

/** Replace BookGenres links and keep GenresJson denormalized titles in sync. */
export async function replaceBookGenres(params: {
  bookID: string;
  actorUserID: string;
  genreIDs: string[];
}): Promise<BookGenreRef[]> {
  await ensureGenreCatalog();
  const resolved = await resolveGenreIDs(params.genreIDs);
  const now = new Date().toISOString();

  await db.delete(bookGenres).where(eq(bookGenres.BookID, params.bookID));
  if (resolved.length > 0) {
    await db.insert(bookGenres).values(
      resolved.map((g, i) => ({
        BookGenreID: randomUUID(),
        BookID: params.bookID,
        GenreID: g.GenreID,
        SortOrder: i,
        CreatedBy: params.actorUserID,
        CreatedDateTime: now,
      })),
    );
  }

  await db
    .update(books)
    .set({
      GenresJson: serializeStringList(resolved.map((g) => g.Title)),
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, params.bookID));

  return listBookGenreRefs(params.bookID);
}

/**
 * Ensure M2M rows exist for a book that still only has GenresJson.
 * Idempotent; does not clear GenresJson values that cannot be mapped.
 */
export async function backfillBookGenresFromJson(
  bookID: string,
  actorUserID: string,
): Promise<BookGenreRef[]> {
  await ensureGenreCatalog();
  const existing = await listBookGenreRefs(bookID);
  if (existing.length > 0) return existing;

  const book = await db
    .select({ GenresJson: books.GenresJson })
    .from(books)
    .where(eq(books.BookID, bookID))
    .limit(1)
    .then((rows) => rows[0]);
  if (!book) return [];

  const tokens = parseStringList(book.GenresJson);
  if (tokens.length === 0) return [];
  const resolved = await resolveLegacyGenreTokens(tokens);
  if (resolved.length === 0) return [];

  return replaceBookGenres({
    bookID,
    actorUserID,
    genreIDs: resolved.map((g) => g.GenreID),
  });
}

/** Accept either GenreIDs or legacy genre tokens; returns resolved GenreIDs. */
export async function normalizeIncomingGenreIDs(params: {
  genreIDs?: string[];
  genres?: string[];
}): Promise<string[] | undefined> {
  if (params.genreIDs !== undefined) {
    const resolved = await resolveGenreIDs(params.genreIDs);
    return resolved.map((g) => g.GenreID);
  }
  if (params.genres !== undefined) {
    const resolved = await resolveLegacyGenreTokens(params.genres);
    return resolved.map((g) => g.GenreID);
  }
  return undefined;
}

export type GenreBookLink = {
  BookID: string;
  Title: string;
  Author: string;
};

/** Books owned by the viewer that are tagged with this genre. */
export async function listBooksForGenre(
  viewerUserID: string,
  genreID: string,
): Promise<GenreBookLink[]> {
  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
    })
    .from(bookGenres)
    .innerJoin(books, eq(books.BookID, bookGenres.BookID))
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(bookGenres.GenreID, genreID),
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.OwnerUserID, viewerUserID),
      ),
    )
    .orderBy(asc(books.Title))
    .limit(200);

  return rows.map((r) => ({
    BookID: r.BookID,
    Title: r.Title,
    Author: r.Author ?? "",
  }));
}
