import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, ilike, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookPlacements,
  books,
  libraries,
  shelves,
  shelfSchemes,
  type Book,
  type BookReadingStatus,
} from "@/lib/db/schema";
import { getOwnedShelfForUser, listSchemeShelves } from "@/lib/schemes";
import { syncBookCredits } from "@/lib/credits";
import {
  ensureShelvedOnDefaultLibrary,
  listPlacementsForBook,
  pickPlacementForLibrary,
  placeBookAcrossOwnerLibraries,
  upsertBookPlacement,
} from "@/lib/placements";
import { listBookPeople } from "@/lib/people";
import { findPublisherByName } from "@/lib/publishers";
import { findBookstoreByName } from "@/lib/bookstores";
import {
  listBookKeywordRefs,
  resolveKeywordIDsForBook,
  setBookKeywords,
  type KeywordRef,
} from "@/lib/keywords";
import { normalizeHonorTier } from "@/lib/honor-tier";
import {
  DEFAULT_LANGUAGE_CODE,
  normalizeLanguageCode,
} from "@/lib/languages";
import {
  getCategory,
  resolveSubjectPair,
  syncBookSubjectFields,
} from "@/lib/categories";
import {
  DEFAULT_CURRENCY,
  parseStringList,
  serializeStringList,
} from "@/lib/catalogs/book-catalogs";
import { moneyCurrencyOrDefault, parseMoneyAmount } from "@/lib/money";
import {
  insertPastReadings,
  upsertActiveReadingRecord,
} from "@/lib/reading-records";
import {
  backfillBookGenresFromJson,
  listBookGenreRefs,
  normalizeIncomingGenreIDs,
  replaceBookGenres,
  type BookGenreRef,
} from "@/lib/genres";
import { resolveBookTypeRef } from "@/lib/book-types";
import { normalizeCoverColor } from "@/lib/catalogs/cover-colors";

function resolveBookTitles(input: {
  title?: string;
  titleFa?: string;
  titleEn?: string;
  titleOriginal?: string;
}) {
  const titleFa = (input.titleFa ?? input.title ?? "").trim();
  const titleEn = (input.titleEn ?? "").trim();
  const titleOriginal = (input.titleOriginal ?? "").trim();
  const title = titleFa || titleEn || titleOriginal;
  return {
    title,
    titleFa: titleFa || title,
    titleEn,
    titleOriginal,
  };
}

export type BookDetail = {
  BookID: string;
  LibraryID: string;
  WorkID: string;
  Title: string;
  TitleFa: string;
  TitleEn: string;
  TitleOriginal: string;
  Author: string;
  Publisher: string;
  Translator: string;
  ISBN: string;
  PublishYear: string;
  /** Edition content language (ISO 639-1). */
  Language: string;
  /** Work original language (ISO 639-1). */
  OriginalLanguage: string;
  /** Translator source language (ISO 639-1); empty if not translation. */
  SourceLanguage: string;
  IsTranslation: boolean;
  EditionNote: string;
  Description: string;
  BookTypeID: string;
  WorkKind: string;
  MainCategoryID: string | null;
  SubCategoryID: string | null;
  MainCategoryTitle: string;
  SubCategoryTitle: string;
  PrimaryCategory: string;
  /** Denormalized genre titles (from GenresJson / linked Genres). */
  Genres: string[];
  /** Linked Genre catalog IDs (BookGenres M2M). */
  GenreIDs: string[];
  GenreDetails: BookGenreRef[];
  Topics: string[];
  Keywords: string[];
  /** Structured keywords (term + meaning identity). */
  KeywordEntries: KeywordRef[];
  PrintRun: string;
  EditionNumber: string;
  VolumeNumber: string;
  TotalVolumes: string;
  IsSetPrice: boolean;
  /** True when this volume inherits set price from volume 1 (read-only). */
  SetPriceLocked: boolean;
  CoverPriceAmount: number | null;
  CoverPriceCurrency: string;
  BookFormat: string;
  BindingType: string;
  IsSlipcase: boolean;
  TrimSize: string;
  PageCount: number | null;
  ChapterCount: number | null;
  DurationMinutes: number | null;
  AcquiredDate: string;
  PurchasePriceAmount: number | null;
  PurchasePriceCurrency: string;
  Bookstore: string;
  IsGift: boolean;
  GiftFrom: string;
  StorageLocation: string;
  PhysicalCondition: string;
  PersonalNote: string;
  RelatedLinks: string;
  ReadingStartedAt: string;
  ReadingFinishedAt: string;
  ReadingProgressPercent: number;
  ReadingNotes: string;
  Quotes: string;
  Characters: string;
  PlotSummary: string;
  ReaderTakeaways: string;
  LastingImpression: string;
  PersonalEvaluation: string;
  StudyIntro: string;
  CoreIdea: string;
  StudyCritique: string;
  StudyConclusion: string;
  CoverPath: string | null;
  CoverColor: string;
  EnrichmentSource: string;
  ShelfID: string | null;
  ShelfName: string | null;
  ShelfSchemeID: string | null;
  ReadingStatus: string;
  UserRating: number | null;
  MasterpieceTier: string;
  QueuePriority: number | null;
  PurchaseQueuePriority: number | null;
  PurchasedDateTime: string | null;
  Placements: import("@/lib/placements").BookPlacementView[];
  People: import("@/lib/people").BookPersonView[];
  PublisherInfo: {
    PublisherID: string;
    Name: string;
    PhotoPath: string | null;
    Notes: string;
  } | null;
  BookstoreInfo: {
    BookstoreID: string;
    Name: string;
    PhotoPath: string | null;
  } | null;
};

const SAMPLE_BOOKS: Array<{
  Title: string;
  Author: string;
  ReadingStatus?: BookReadingStatus;
  InQueue?: boolean;
}> = [
  {
    Title: "قلعه حیوانات",
    Author: "جورج اورول",
    ReadingStatus: "read",
  },
  {
    Title: "حیوان انسان",
    Author: "یووال نوح هراری",
    ReadingStatus: "reading",
    InQueue: true,
  },
  {
    Title: "حیوان شناسی",
    Author: "جمعی از نویسندگان",
  },
  { Title: "داستان دو شهر", Author: "چارلز دیکنز" },
  {
    Title: "بوف کور",
    Author: "صادق هدایت",
    ReadingStatus: "unread",
    InQueue: true,
  },
  { Title: "شازده کوچولو", Author: "آنتوان دو سنت‌اگزوپری", ReadingStatus: "read" },
  { Title: "سال‌های ابری", Author: "علی حیوانی" },
  {
    Title: "کیمیاگر",
    Author: "پائولو کوئیلو",
    ReadingStatus: "unread",
    InQueue: true,
  },
];

/**
 * Soft-remove demo seeds. Hosted Postgres must stay empty until the user adds
 * real books — auto-seed made shelf counts look like "8 books I never added".
 */
async function retireSampleBooks(
  libraryID: string,
  actorUserID: string,
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .update(books)
    .set({
      IsActive: false,
      ShelfID: null,
      QueuePriority: null,
      PurchaseQueuePriority: null,
      ModifiedBy: actorUserID,
      ModifiedDateTime: now,
    })
    .where(
      and(
        eq(books.LibraryID, libraryID),
        eq(books.EnrichmentSource, "sample"),
        eq(books.IsActive, true),
      ),
    );
}

/** Skip repeat sample-retire probes within a warm process. */
const sampleRetireChecked = new Set<string>();

/** Seed demo titles once per local library so search/queue have content. */
export async function ensureSampleBooks(
  libraryID: string,
  actorUserID: string,
  preferredShelfIDs: string[] = [],
): Promise<void> {
  // Cloud / hosted: never invent catalog rows; retire leftovers only if any remain.
  if (
    process.env.MOKUROKU_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim()
  ) {
    if (sampleRetireChecked.has(libraryID)) return;
    const leftover = await db
      .select({ BookID: books.BookID })
      .from(books)
      .where(
        and(
          eq(books.LibraryID, libraryID),
          eq(books.EnrichmentSource, "sample"),
          eq(books.IsActive, true),
        ),
      )
      .limit(1)
      .then((rows) => rows[0]);
    if (leftover) await retireSampleBooks(libraryID, actorUserID);
    sampleRetireChecked.add(libraryID);
    return;
  }

  const existing = await db
    .select({ BookID: books.BookID })
    .from(books)
    .where(and(eq(books.LibraryID, libraryID), eq(books.IsActive, true)))
    .limit(1)
    .then((rows) => rows[0]);
  if (existing) return;

  const now = new Date().toISOString();
  let queueRank = 0;
  const sampleRows = SAMPLE_BOOKS.map((b, index) => {
    const shelfID =
      preferredShelfIDs.length > 0
        ? preferredShelfIDs[index % preferredShelfIDs.length]!
        : null;
    const inQueue = !!b.InQueue;
    const bookID = randomUUID();
    return {
      BookID: bookID,
      LibraryID: libraryID,
      WorkID: bookID,
      Title: b.Title,
      Author: b.Author,
      Publisher: "",
      Translator: "",
      ISBN: "",
      PublishYear: "",
      Language: "fa",
      EditionNote: "",
      Description: "",
      CoverPath: null as string | null,
      CoverColor: "",
      EnrichmentSource: "sample",
      ShelfID: shelfID,
      ReadingStatus: b.ReadingStatus ?? "unread",
      QueuePriority: inQueue ? queueRank++ : null,
      IsActive: true,
      CreatedBy: actorUserID,
      CreatedDateTime: now,
      ModifiedBy: actorUserID,
      ModifiedDateTime: now,
    };
  });
  await db.insert(books).values(sampleRows);
  for (const row of sampleRows) {
    await syncBookCredits({
      actorUserID,
      bookID: row.BookID,
      author: row.Author,
      translator: row.Translator,
      publisher: row.Publisher,
    });
  }
}

export type BookSearchHit = {
  BookID: string;
  Title: string;
  Author: string;
  LibraryID: string;
  LibraryName: string;
  ReadingStatus: string;
  CoverPath: string | null;
  CoverColor: string | null;
  MatchOn: "title" | "author" | "both" | "keyword";
};

function escapeLike(value: string) {
  return value.replace(/[%_\\]/g, (ch) => `\\${ch}`);
}

export async function searchBooks(params: {
  ownerUserID: string;
  query: string;
  libraryID?: string;
  allLibraries?: boolean;
  limit?: number;
}): Promise<BookSearchHit[]> {
  const q = params.query.trim();
  if (q.length < 1) return [];

  const ownedLibs = await db
    .select({
      LibraryID: libraries.LibraryID,
      Name: libraries.Name,
    })
    .from(libraries)
    .where(
      and(
        eq(libraries.OwnerUserID, params.ownerUserID),
        eq(libraries.IsActive, true),
      ),
    );

  if (ownedLibs.length === 0) return [];

  let scope = ownedLibs;
  if (!params.allLibraries) {
    if (!params.libraryID) return [];
    scope = ownedLibs.filter((l) => l.LibraryID === params.libraryID);
    if (scope.length === 0) return [];
  }

  for (const lib of scope) {
    await ensureSampleBooks(lib.LibraryID, params.ownerUserID);
  }

  const libIds = scope.map((l) => l.LibraryID);
  const nameById = new Map(scope.map((l) => [l.LibraryID, l.Name]));
  const pattern = `%${escapeLike(q)}%`;
  const limit = Math.min(30, Math.max(1, params.limit ?? 12));

  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      LibraryID: books.LibraryID,
      ReadingStatus: books.ReadingStatus,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
      KeywordsJson: books.KeywordsJson,
    })
    .from(books)
    .where(
      and(
        eq(books.IsActive, true),
        inArray(books.LibraryID, libIds),
        or(
          ilike(books.Title, pattern),
          ilike(books.Author, pattern),
          ilike(books.KeywordsJson, pattern),
        ),
      ),
    )
    .orderBy(asc(books.Title))
    .limit(limit);

  const qLower = q.toLocaleLowerCase("fa");
  return rows.map((row) => {
    const titleHit = row.Title.toLocaleLowerCase("fa").includes(qLower);
    const authorHit = row.Author.toLocaleLowerCase("fa").includes(qLower);
    const keywordHit = parseStringList(row.KeywordsJson).some((k) =>
      k.toLocaleLowerCase("fa").includes(qLower),
    );
    const matchOn: BookSearchHit["MatchOn"] =
      titleHit && authorHit
        ? "both"
        : authorHit
          ? "author"
          : titleHit
            ? "title"
            : keywordHit
              ? "keyword"
              : "title";
    return {
      BookID: row.BookID,
      Title: row.Title,
      Author: row.Author,
      LibraryID: row.LibraryID,
      LibraryName: nameById.get(row.LibraryID) ?? "",
      ReadingStatus: row.ReadingStatus ?? "unread",
      CoverPath: row.CoverPath ?? null,
      CoverColor: row.CoverColor ?? null,
      MatchOn: matchOn,
    };
  });
}

export async function countBooksByShelfIDs(
  shelfIDs: string[],
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const id of shelfIDs) out[id] = 0;
  if (shelfIDs.length === 0) return out;

  const rows = await db
    .select({
      ShelfID: books.ShelfID,
      Count: sql<number>`count(*)`,
    })
    .from(books)
    .where(
      and(
        eq(books.IsActive, true),
        inArray(books.ShelfID, shelfIDs),
      ),
    )
    .groupBy(books.ShelfID);

  for (const row of rows) {
    if (row.ShelfID) out[row.ShelfID] = Number(row.Count) || 0;
  }
  return out;
}

export type QueueBook = {
  BookID: string;
  Title: string;
  Author: string;
  ReadingStatus: string;
  QueuePriority: number;
  CoverPath: string | null;
  CoverColor: string;
};

export type CatalogBook = {
  BookID: string;
  Title: string;
  Author: string;
  Publisher: string;
  Translator: string;
  ReadingStatus: string;
  QueuePriority: number | null;
  ShelfID: string | null;
  CoverPath: string | null;
  CoverColor: string;
  UserRating: number | null;
  MasterpieceTier: string;
};

export async function listLibraryBooks(
  libraryID: string,
): Promise<CatalogBook[]> {
  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      Publisher: books.Publisher,
      Translator: books.Translator,
      ReadingStatus: books.ReadingStatus,
      QueuePriority: books.QueuePriority,
      ShelfID: books.ShelfID,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
      UserRating: books.UserRating,
      MasterpieceTier: books.MasterpieceTier,
    })
    .from(books)
    .where(and(eq(books.LibraryID, libraryID), eq(books.IsActive, true)));

  const schemes = await db
    .select({
      ShelfSchemeID: shelfSchemes.ShelfSchemeID,
      IsDefault: shelfSchemes.IsDefault,
    })
    .from(shelfSchemes)
    .where(
      and(
        eq(shelfSchemes.LibraryID, libraryID),
        eq(shelfSchemes.IsActive, true),
      ),
    );
  const defaultScheme =
    schemes.find((s) => s.IsDefault) ?? schemes[0] ?? null;

  const catalog = rows.map((r) => ({
    BookID: r.BookID,
    Title: r.Title,
    Author: r.Author,
    Publisher: r.Publisher ?? "",
    Translator: r.Translator ?? "",
    ReadingStatus: r.ReadingStatus ?? "unread",
    QueuePriority: r.QueuePriority,
    ShelfID: r.ShelfID,
    CoverPath: r.CoverPath ?? null,
    CoverColor: r.CoverColor ?? "",
    UserRating: r.UserRating ?? null,
    MasterpieceTier: r.MasterpieceTier ?? "",
  }));

  if (!defaultScheme) {
    return catalog.sort((a, b) => a.Title.localeCompare(b.Title, "fa"));
  }

  const shelfRows = await db
    .select({
      ShelfID: shelves.ShelfID,
      SortOrder: shelves.SortOrder,
    })
    .from(shelves)
    .where(
      and(
        eq(shelves.ShelfSchemeID, defaultScheme.ShelfSchemeID),
        eq(shelves.IsActive, true),
      ),
    )
    .orderBy(asc(shelves.SortOrder), asc(shelves.CreatedDateTime));
  const shelfIndex = new Map(
    shelfRows.map((shelf, index) => [shelf.ShelfID, index]),
  );
  const shelfIDs = shelfRows.map((shelf) => shelf.ShelfID);
  const placements =
    shelfIDs.length === 0
      ? []
      : await db
          .select({
            BookID: bookPlacements.BookID,
            ShelfID: bookPlacements.ShelfID,
            SortOrder: bookPlacements.SortOrder,
          })
          .from(bookPlacements)
          .where(
            and(
              eq(bookPlacements.LibraryID, libraryID),
              inArray(bookPlacements.ShelfID, shelfIDs),
            ),
          );

  const placeByBook = new Map<
    string,
    { shelfIndex: number; sortOrder: number }
  >();
  for (const placement of placements) {
    if (!placement.ShelfID) continue;
    const index = shelfIndex.get(placement.ShelfID);
    if (index === undefined) continue;
    const prev = placeByBook.get(placement.BookID);
    if (
      !prev ||
      index < prev.shelfIndex ||
      (index === prev.shelfIndex && placement.SortOrder < prev.sortOrder)
    ) {
      placeByBook.set(placement.BookID, {
        shelfIndex: index,
        sortOrder: placement.SortOrder,
      });
    }
  }

  return catalog.sort((a, b) => {
    const pa = placeByBook.get(a.BookID);
    const pb = placeByBook.get(b.BookID);
    if (pa && pb) {
      if (pa.shelfIndex !== pb.shelfIndex) return pa.shelfIndex - pb.shelfIndex;
      if (pa.sortOrder !== pb.sortOrder) return pa.sortOrder - pb.sortOrder;
    } else if (pa) return -1;
    else if (pb) return 1;
    return a.Title.localeCompare(b.Title, "fa");
  });
}

export function splitGiftNames(raw: string | null | undefined): string[] {
  return String(raw ?? "")
    .split(/\s*[،,؛;]\s*/)
    .map((name) => name.trim())
    .filter(Boolean);
}

export function joinGiftNames(names: string[]): string {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const name of names) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase("fa");
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
  }
  return clean.join("، ").slice(0, 800);
}

export async function listGiftGiverNames(
  ownerUserID: string,
): Promise<string[]> {
  const libraryRows = await db
    .select({ LibraryID: libraries.LibraryID })
    .from(libraries)
    .where(eq(libraries.OwnerUserID, ownerUserID));
  const libraryIDs = libraryRows.map((row) => row.LibraryID);
  if (libraryIDs.length === 0) return [];
  const rows = await db
    .select({ GiftFrom: books.GiftFrom })
    .from(books)
    .where(and(inArray(books.LibraryID, libraryIDs), eq(books.IsActive, true)));
  const names = new Map<string, string>();
  for (const row of rows) {
    for (const name of splitGiftNames(row.GiftFrom)) {
      const key = name.toLocaleLowerCase("fa");
      if (!names.has(key)) names.set(key, name);
    }
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, "fa"));
}

export type WorkVolume = {
  BookID: string;
  VolumeNumber: string;
  Title: string;
};

export async function listWorkVolumes(
  actorUserID: string,
  bookID: string,
): Promise<WorkVolume[]> {
  const book = await getOwnedBookForUser(actorUserID, bookID);
  if (!book) throw new Error("not_found");
  const workID = book.WorkID || book.BookID;
  const rows = await db
    .select({
      BookID: books.BookID,
      VolumeNumber: books.VolumeNumber,
      Title: books.Title,
    })
    .from(books)
    .where(
      and(
        eq(books.LibraryID, book.LibraryID),
        eq(books.IsActive, true),
        or(eq(books.WorkID, workID), eq(books.BookID, book.BookID)),
      ),
    );
  return rows.sort((a, b) => {
    const na = Number(String(a.VolumeNumber).replace(/[^\d]/g, "")) || 0;
    const nb = Number(String(b.VolumeNumber).replace(/[^\d]/g, "")) || 0;
    if (na !== nb) return na - nb;
    return a.Title.localeCompare(b.Title, "fa");
  });
}

export async function completeWorkVolumes(params: {
  actorUserID: string;
  bookID: string;
  totalVolumes?: string;
}): Promise<WorkVolume[]> {
  const book = await getOwnedBookForUser(params.actorUserID, params.bookID);
  if (!book) throw new Error("not_found");
  const total = Number(
    String(params.totalVolumes ?? book.TotalVolumes ?? "")
      .replace(/[^\d]/g, "")
      .trim(),
  );
  if (!Number.isFinite(total) || total < 2 || total > 40) {
    throw new Error("invalid_volumes");
  }
  const workID = book.WorkID || book.BookID;
  await db
    .update(books)
    .set({
      WorkID: workID,
      TotalVolumes: String(total),
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: new Date().toISOString(),
    })
    .where(
      and(
        eq(books.LibraryID, book.LibraryID),
        or(eq(books.WorkID, workID), eq(books.BookID, book.BookID)),
      ),
    );
  if (!book.VolumeNumber?.trim()) {
    await db
      .update(books)
      .set({
        VolumeNumber: "1",
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: new Date().toISOString(),
      })
      .where(eq(books.BookID, book.BookID));
  }

  const existing = await listWorkVolumes(params.actorUserID, book.BookID);
  const have = new Set(
    existing.map((row) =>
      String(Number(String(row.VolumeNumber).replace(/[^\d]/g, "")) || 0),
    ),
  );
  for (let n = 1; n <= total; n += 1) {
    if (have.has(String(n))) continue;
    await createBook({
      libraryID: book.LibraryID,
      actorUserID: params.actorUserID,
      title: book.Title,
      titleFa: book.TitleFa,
      titleEn: book.TitleEn,
      titleOriginal: book.TitleOriginal,
      author: book.Author,
      publisher: book.Publisher,
      translator: book.Translator,
      isbn: book.ISBN,
      publishYear: book.PublishYear,
      language: book.Language,
      originalLanguage: book.OriginalLanguage,
      sourceLanguage: book.SourceLanguage,
      isTranslation: !!book.IsTranslation,
      editionNote: book.EditionNote,
      description: book.Description,
      bookTypeID: book.BookTypeID,
      workKind: book.WorkKind,
      printRun: book.PrintRun,
      editionNumber: book.EditionNumber,
      volumeNumber: String(n),
      totalVolumes: String(total),
      isSetPrice: !!book.IsSetPrice,
      coverPriceAmount: book.IsSetPrice ? null : book.CoverPriceAmount,
      coverPriceCurrency: book.CoverPriceCurrency,
      bookFormat: book.BookFormat,
      bindingType: book.BindingType,
      isSlipcase: !!book.IsSlipcase,
      trimSize: book.TrimSize,
      acquiredDate: book.AcquiredDate,
      purchasePriceAmount: book.IsSetPrice ? null : book.PurchasePriceAmount,
      bookstore: book.Bookstore,
      isGift: !!book.IsGift,
      giftFrom: book.GiftFrom,
      storageLocation: book.StorageLocation,
      physicalCondition: book.PhysicalCondition,
      coverColor: book.CoverColor,
      workID,
      readingStatus: "unread",
    });
  }
  return listWorkVolumes(params.actorUserID, book.BookID);
}

function volumeDigits(raw: string | null | undefined): number {
  return Number(String(raw ?? "").replace(/[^\d]/g, "")) || 0;
}

/** Link an existing library book as another volume of this work. */
export async function attachWorkVolume(params: {
  actorUserID: string;
  bookID: string;
  attachBookID: string;
  volumeNumber?: string;
  currentVolumeNumber?: string;
  totalVolumes?: string;
}): Promise<WorkVolume[]> {
  const book = await getOwnedBookForUser(params.actorUserID, params.bookID);
  const other = await getOwnedBookForUser(
    params.actorUserID,
    params.attachBookID,
  );
  if (!book || !other) throw new Error("not_found");
  if (other.BookID === book.BookID || other.LibraryID !== book.LibraryID) {
    throw new Error("invalid_volumes");
  }

  const workID = book.WorkID || book.BookID;
  const existing = await listWorkVolumes(params.actorUserID, book.BookID);
  if (existing.some((row) => row.BookID === other.BookID)) {
    return existing;
  }

  const currentVolume =
    String(params.currentVolumeNumber ?? "").trim() ||
    book.VolumeNumber?.trim() ||
    "1";
  const used = new Set(
    existing.map((row) => volumeDigits(row.VolumeNumber)).filter((n) => n > 0),
  );
  const currentDigits = volumeDigits(currentVolume);
  if (currentDigits > 0) used.add(currentDigits);

  let volumeNumber = String(params.volumeNumber ?? "").trim();
  if (!volumeNumber) {
    let next = 1;
    while (used.has(next)) next += 1;
    volumeNumber = String(next);
  }
  const chosen = volumeDigits(volumeNumber);
  if (chosen < 1 || chosen > 40 || used.has(chosen)) {
    throw new Error("invalid_volumes");
  }

  const requestedTotal = String(
    params.totalVolumes ?? book.TotalVolumes ?? other.TotalVolumes ?? "",
  ).trim();
  const requestedCount = volumeDigits(requestedTotal);
  const nextCount = existing.length + 1;
  const totalVolumes =
    requestedCount > 0 && requestedCount < nextCount
      ? String(nextCount)
      : requestedTotal;
  const now = new Date().toISOString();

  await db
    .update(books)
    .set({
      WorkID: workID,
      VolumeNumber: currentVolume,
      TotalVolumes: totalVolumes || book.TotalVolumes || "",
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, book.BookID));

  await db
    .update(books)
    .set({
      WorkID: workID,
      VolumeNumber: volumeNumber,
      TotalVolumes: totalVolumes || other.TotalVolumes || "",
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, other.BookID));

  return listWorkVolumes(params.actorUserID, book.BookID);
}

/**
 * Books that live on an active shelf in this library's default scheme
 * (falls back to any active scheme). Queue-only / unshelved placements and
 * inactive shelves/schemes are excluded so the drawer badge matches the
 * spines the user sees on the library home — not study/purchase queues.
 */
/** SQL expression preserving the default-scheme and legacy-placement count rules. */
export function activeBookCountSql(libraryID: string) {
  return sql`(
    WITH placed AS (
      SELECT count(distinct b."BookID") AS n
      FROM "Books" b
      INNER JOIN "BookPlacements" p ON p."BookID" = b."BookID"
      INNER JOIN "Shelves" sh ON sh."ShelfID" = p."ShelfID"
      INNER JOIN "ShelfSchemes" sc ON sc."ShelfSchemeID" = sh."ShelfSchemeID"
      WHERE b."LibraryID" = ${libraryID}
        AND b."IsActive" = true
        AND p."LibraryID" = ${libraryID}
        AND p."ShelfID" IS NOT NULL
        AND sh."IsActive" = true
        AND sc."IsActive" = true
        AND sc."LibraryID" = ${libraryID}
        AND (
          NOT EXISTS (
            SELECT 1 FROM "ShelfSchemes" d
            WHERE d."LibraryID" = ${libraryID}
              AND d."IsActive" = true AND d."IsDefault" = true
          )
          OR sc."ShelfSchemeID" = (
            SELECT d."ShelfSchemeID" FROM "ShelfSchemes" d
            WHERE d."LibraryID" = ${libraryID}
              AND d."IsActive" = true AND d."IsDefault" = true
            LIMIT 1
          )
        )
    )
    SELECT CASE WHEN placed.n > 0 THEN placed.n ELSE (
      SELECT count(*) FROM "Books" legacy
      WHERE legacy."LibraryID" = ${libraryID}
        AND legacy."IsActive" = true
        AND legacy."ShelfID" IS NOT NULL
    ) END FROM placed
  )`
}

export async function countActiveBooksInLibrary(
  libraryID: string,
): Promise<number> {
  const result = await db.execute(
    sql`SELECT ${activeBookCountSql(libraryID)} AS count`,
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function countReadingQueue(libraryID: string): Promise<number> {
  const row = await db
    .select({ count: sql<number>`count(*)` })
    .from(books)
    .where(
      and(
        eq(books.LibraryID, libraryID),
        eq(books.IsActive, true),
        isNotNull(books.QueuePriority),
      ),
    )
    .then((rows) => rows[0]);
  return Number(row?.count ?? 0);
}

export async function countPurchaseQueue(libraryID: string): Promise<number> {
  const row = await db
    .select({ count: sql<number>`count(*)` })
    .from(books)
    .where(
      and(
        eq(books.LibraryID, libraryID),
        eq(books.IsActive, true),
        isNotNull(books.PurchaseQueuePriority),
      ),
    )
    .then((rows) => rows[0]);
  return Number(row?.count ?? 0);
}

export async function listReadingQueue(
  libraryID: string,
): Promise<QueueBook[]> {
  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      ReadingStatus: books.ReadingStatus,
      QueuePriority: books.QueuePriority,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
    })
    .from(books)
    .where(
      and(
        eq(books.LibraryID, libraryID),
        eq(books.IsActive, true),
        isNotNull(books.QueuePriority),
      ),
    )
    .orderBy(asc(books.QueuePriority), asc(books.Title));

  return rows
    .filter((r) => r.QueuePriority !== null)
    .map((r) => ({
      BookID: r.BookID,
      Title: r.Title,
      Author: r.Author,
      ReadingStatus: r.ReadingStatus ?? "unread",
      QueuePriority: r.QueuePriority as number,
      CoverPath: r.CoverPath ?? null,
      CoverColor: r.CoverColor ?? "",
    }));
}

export async function getOwnedBookForUser(
  ownerUserID: string,
  bookID: string,
): Promise<Book | null> {
  const row = await db
    .select({ book: books })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.BookID, bookID),
        eq(books.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
        eq(libraries.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return row?.book ?? null;
}

export async function getBookDetailForUser(
  ownerUserID: string,
  bookID: string,
): Promise<BookDetail | null> {
  const book = await getOwnedBookForUser(ownerUserID, bookID);
  if (!book) return null;

  const publisherName = book.Publisher ?? "";
  const [shelf, publisherRow, bookstoreRow, placements, people, genreRefs, keywordEntries] =
    await Promise.all([
      book.ShelfID
        ? db
            .select({
              Name: shelves.Name,
              ShelfSchemeID: shelves.ShelfSchemeID,
            })
            .from(shelves)
            .where(
              and(eq(shelves.ShelfID, book.ShelfID), eq(shelves.IsActive, true)),
            )
            .limit(1)
            .then((rows) => rows[0] ?? null)
        : Promise.resolve(null),
      publisherName
        ? findPublisherByName(ownerUserID, publisherName)
        : Promise.resolve(null),
      book.Bookstore
        ? findBookstoreByName(ownerUserID, book.Bookstore)
        : Promise.resolve(null),
      listPlacementsForBook(book.BookID),
      listBookPeople(book.BookID, ownerUserID),
      (async () => {
        let refs = await listBookGenreRefs(book.BookID);
        if (refs.length === 0 && parseStringList(book.GenresJson).length > 0) {
          refs = await backfillBookGenresFromJson(book.BookID, ownerUserID);
        }
        return refs;
      })(),
      listBookKeywordRefs(book.BookID, ownerUserID),
    ]);

  const genreTitles =
    genreRefs.length > 0
      ? genreRefs.map((g) => g.Title)
      : parseStringList(book.GenresJson);

  const workID = book.WorkID || book.BookID;
  const volumeNum = (book.VolumeNumber ?? "").trim();
  let isSetPrice = !!book.IsSetPrice;
  let coverPriceAmount = book.CoverPriceAmount ?? null;
  let coverPriceCurrency = moneyCurrencyOrDefault(book.CoverPriceCurrency);
  let setPriceLocked = false;
  if (workID && volumeNum && volumeNum !== "1") {
    const vol1 = await db
      .select({
        IsSetPrice: books.IsSetPrice,
        CoverPriceAmount: books.CoverPriceAmount,
        CoverPriceCurrency: books.CoverPriceCurrency,
      })
      .from(books)
      .where(
        and(
          eq(books.WorkID, workID),
          eq(books.LibraryID, book.LibraryID),
          eq(books.IsActive, true),
          or(eq(books.VolumeNumber, "1"), eq(books.VolumeNumber, "")),
        ),
      )
      .limit(1)
      .then((rows) => rows[0] ?? null);
    if (vol1?.IsSetPrice) {
      isSetPrice = true;
      setPriceLocked = true;
      coverPriceAmount = vol1.CoverPriceAmount ?? null;
      coverPriceCurrency = moneyCurrencyOrDefault(vol1.CoverPriceCurrency);
    }
  }

  const fromPlacement = pickPlacementForLibrary(placements, book.LibraryID);

  return {
    BookID: book.BookID,
    LibraryID: book.LibraryID,
    WorkID: workID,
    Title: book.Title,
    TitleFa: book.TitleFa || book.Title || "",
    TitleEn: book.TitleEn ?? "",
    TitleOriginal: book.TitleOriginal ?? "",
    Author: book.Author,
    Publisher: publisherName,
    Translator: book.Translator ?? "",
    ISBN: book.ISBN ?? "",
    PublishYear: book.PublishYear ?? "",
    Language: normalizeLanguageCode(
      book.Language || book.OriginalLanguage,
      DEFAULT_LANGUAGE_CODE,
    ),
    OriginalLanguage: normalizeLanguageCode(
      book.OriginalLanguage || book.Language,
      DEFAULT_LANGUAGE_CODE,
    ),
    SourceLanguage: book.SourceLanguage
      ? normalizeLanguageCode(book.SourceLanguage, "")
      : "",
    IsTranslation: !!book.IsTranslation,
    EditionNote: book.EditionNote ?? "",
    Description: book.Description ?? "",
    BookTypeID: book.BookTypeID ?? "",
    WorkKind: book.WorkKind ?? "general",
    MainCategoryID: book.MainCategoryID ?? null,
    SubCategoryID: book.SubCategoryID ?? null,
    MainCategoryTitle: book.PrimaryCategory ?? "",
    SubCategoryTitle: parseStringList(book.TopicsJson)[0] ?? "",
    PrimaryCategory: book.PrimaryCategory ?? "",
    Genres: genreTitles,
    GenreIDs: genreRefs.map((g) => g.GenreID),
    GenreDetails: genreRefs,
    Topics: parseStringList(book.TopicsJson),
    Keywords:
      keywordEntries.length > 0
        ? keywordEntries.map((k) => k.Term)
        : parseStringList(book.KeywordsJson),
    KeywordEntries: keywordEntries,
    PrintRun: book.PrintRun ?? "",
    EditionNumber: book.EditionNumber ?? "",
    VolumeNumber: book.VolumeNumber ?? "",
    TotalVolumes: book.TotalVolumes ?? "",
    IsSetPrice: isSetPrice,
    SetPriceLocked: setPriceLocked,
    CoverPriceAmount: coverPriceAmount,
    CoverPriceCurrency: coverPriceCurrency,
    BookFormat: book.BookFormat || "print",
    BindingType: book.BindingType || "paperback",
    IsSlipcase: !!book.IsSlipcase,
    TrimSize: book.TrimSize ?? "",
    PageCount: book.PageCount ?? null,
    ChapterCount: book.ChapterCount ?? null,
    DurationMinutes: book.DurationMinutes ?? null,
    AcquiredDate: book.AcquiredDate ?? "",
    PurchasePriceAmount: book.PurchasePriceAmount ?? null,
    PurchasePriceCurrency: moneyCurrencyOrDefault(book.PurchasePriceCurrency),
    Bookstore: book.Bookstore ?? "",
    IsGift: !!book.IsGift,
    GiftFrom: book.GiftFrom ?? "",
    StorageLocation: book.StorageLocation ?? "",
    PhysicalCondition: book.PhysicalCondition ?? "",
    PersonalNote: book.PersonalNote ?? "",
    RelatedLinks: book.RelatedLinks ?? "[]",
    ReadingStartedAt: book.ReadingStartedAt ?? "",
    ReadingFinishedAt: book.ReadingFinishedAt ?? "",
    ReadingProgressPercent: book.ReadingProgressPercent ?? 0,
    ReadingNotes: book.ReadingNotes ?? "",
    Quotes: book.Quotes ?? "",
    Characters: book.Characters ?? "",
    PlotSummary: book.PlotSummary ?? "",
    ReaderTakeaways: book.ReaderTakeaways ?? "",
    LastingImpression: book.LastingImpression ?? "",
    PersonalEvaluation: book.PersonalEvaluation ?? "",
    StudyIntro: book.StudyIntro ?? "",
    CoreIdea: book.CoreIdea ?? "",
    StudyCritique: book.StudyCritique ?? "",
    StudyConclusion: book.StudyConclusion ?? "",
    CoverPath: book.CoverPath ?? null,
    CoverColor: book.CoverColor ?? "",
    EnrichmentSource: book.EnrichmentSource ?? "",
    // Prefer denormalized Books.ShelfID; fall back to a real placement so
    // detail/edit never show «بدون قفسه» when the book sits on a named shelf.
    ShelfID: book.ShelfID ?? fromPlacement?.ShelfID ?? null,
    ShelfName: shelf?.Name ?? fromPlacement?.ShelfName ?? null,
    ShelfSchemeID:
      shelf?.ShelfSchemeID ?? fromPlacement?.ShelfSchemeID ?? null,
    ReadingStatus: book.ReadingStatus ?? "unread",
    UserRating: book.UserRating ?? null,
    MasterpieceTier: normalizeHonorTier(book.MasterpieceTier),
    QueuePriority: book.QueuePriority ?? null,
    PurchaseQueuePriority: book.PurchaseQueuePriority ?? null,
    PurchasedDateTime: book.PurchasedDateTime ?? null,
    Placements: placements,
    People: people,
    PublisherInfo: publisherRow
      ? {
          PublisherID: publisherRow.PublisherID,
          Name: publisherRow.Name,
          PhotoPath: publisherRow.PhotoPath ?? null,
          Notes: publisherRow.Notes ?? "",
        }
      : null,
    BookstoreInfo: bookstoreRow
      ? {
          BookstoreID: bookstoreRow.BookstoreID,
          Name: bookstoreRow.Name,
          PhotoPath: bookstoreRow.PhotoPath ?? null,
        }
      : null,
  };
}

export async function updateBookShelf(params: {
  bookID: string;
  actorUserID: string;
  shelfID: string | null;
}): Promise<BookDetail> {
  const book = await getOwnedBookForUser(params.actorUserID, params.bookID);
  if (!book) throw new Error("not_found");

  let nextShelfID: string | null = null;
  if (params.shelfID) {
    const owned = await getOwnedShelfForUser(
      params.actorUserID,
      params.shelfID,
    );
    if (!owned || owned.scheme.LibraryID !== book.LibraryID) {
      throw new Error("invalid_shelf");
    }
    nextShelfID = owned.shelf.ShelfID;
  }

  await upsertBookPlacement({
    actorUserID: params.actorUserID,
    bookID: params.bookID,
    libraryID: book.LibraryID,
    shelfID: nextShelfID,
  });

  const detail = await getBookDetailForUser(
    params.actorUserID,
    params.bookID,
  );
  if (!detail) throw new Error("not_found");
  return detail;
}

export type UpdateBookFieldsInput = {
  bookID: string;
  actorUserID: string;
  /** When auto-shelving after purchase/reading, prefer this shelf. */
  preferredShelfID?: string | null;
  title?: string;
  titleFa?: string;
  titleEn?: string;
  titleOriginal?: string;
  author?: string;
  publisher?: string;
  translator?: string;
  isbn?: string;
  publishYear?: string;
  language?: string;
  originalLanguage?: string;
  sourceLanguage?: string;
  isTranslation?: boolean;
  editionNote?: string;
  description?: string;
  bookTypeID?: string;
  workKind?: string;
  primaryCategory?: string;
  mainCategoryID?: string | null;
  subCategoryID?: string | null;
  genreIDs?: string[];
  genres?: string[];
  topics?: string[];
  keywords?: string[];
  keywordIDs?: string[];
  printRun?: string;
  editionNumber?: string;
  volumeNumber?: string;
  totalVolumes?: string;
  isSetPrice?: boolean;
  coverPriceAmount?: number | null | string;
  coverPriceCurrency?: string;
  bookFormat?: string;
  bindingType?: string;
  isSlipcase?: boolean;
  trimSize?: string;
  pageCount?: number | null | string;
  chapterCount?: number | null | string;
  durationMinutes?: number | null;
  acquiredDate?: string;
  purchasePriceAmount?: number | null | string;
  purchasePriceCurrency?: string;
  bookstore?: string;
  isGift?: boolean;
  giftFrom?: string;
  storageLocation?: string;
  physicalCondition?: string;
  personalNote?: string;
  relatedLinks?: string;
  readingStartedAt?: string;
  readingFinishedAt?: string;
  readingProgressPercent?: number;
  reread?: boolean;
  readingNotes?: string;
  quotes?: string;
  characters?: string;
  plotSummary?: string;
  readerTakeaways?: string;
  lastingImpression?: string;
  personalEvaluation?: string;
  studyIntro?: string;
  coreIdea?: string;
  studyCritique?: string;
  studyConclusion?: string;
  readingStatus?: BookReadingStatus;
  userRating?: number | null;
  masterpieceTier?: string;
  workID?: string;
  coverColor?: string;
};

export async function updateBookFields(
  params: UpdateBookFieldsInput,
): Promise<BookDetail> {
  const book = await getOwnedBookForUser(params.actorUserID, params.bookID);
  if (!book) throw new Error("not_found");

  const titles = resolveBookTitles({
    title:
      params.title !== undefined
        ? params.title
        : params.titleFa !== undefined ||
            params.titleEn !== undefined ||
            params.titleOriginal !== undefined
          ? undefined
          : book.Title,
    titleFa:
      params.titleFa !== undefined
        ? params.titleFa
        : params.title !== undefined
          ? params.title
          : book.TitleFa || book.Title,
    titleEn:
      params.titleEn !== undefined ? params.titleEn : book.TitleEn,
    titleOriginal:
      params.titleOriginal !== undefined
        ? params.titleOriginal
        : book.TitleOriginal,
  });
  if (!titles.title) throw new Error("title_required");

  const nextAuthor =
    params.author !== undefined ? params.author.trim() : book.Author;
  if (!nextAuthor) throw new Error("author_required");

  const now = new Date().toISOString();
  const pageCountRaw =
    params.pageCount !== undefined
      ? parseMoneyAmount(params.pageCount)
      : book.PageCount ?? null;

  const readingTouched =
    params.readingStatus !== undefined ||
    params.readingStartedAt !== undefined ||
    params.readingFinishedAt !== undefined ||
    params.readingProgressPercent !== undefined ||
    params.readingNotes !== undefined ||
    params.quotes !== undefined ||
    params.userRating !== undefined;

  let readingMirror: Awaited<ReturnType<typeof upsertActiveReadingRecord>> | null =
    null;
  if (params.reread) {
    const closed = ["read", "abandoned", "paused"].includes(
      book.ReadingStatus ?? "",
    );
    if (closed && (book.ReadingStartedAt || book.ReadingFinishedAt)) {
      await insertPastReadings(params.bookID, params.actorUserID, [
        {
          startedAt: book.ReadingStartedAt ?? "",
          finishedAt: book.ReadingFinishedAt ?? "",
        },
      ]);
    }
  }
  if (readingTouched) {
    readingMirror = await upsertActiveReadingRecord({
      bookID: params.bookID,
      actorUserID: params.actorUserID,
      status: params.readingStatus ?? book.ReadingStatus ?? "unread",
      startedAt:
        params.readingStartedAt !== undefined
          ? params.readingStartedAt
          : book.ReadingStartedAt ?? "",
      finishedAt:
        params.readingFinishedAt !== undefined
          ? params.readingFinishedAt
          : book.ReadingFinishedAt ?? "",
      progressPercent:
        params.readingProgressPercent !== undefined
          ? params.readingProgressPercent
          : book.ReadingProgressPercent ?? 0,
      rating:
        params.userRating !== undefined
          ? params.userRating
          : book.UserRating ?? null,
      notes:
        params.readingNotes !== undefined
          ? params.readingNotes
          : book.ReadingNotes ?? "",
      quotes:
        params.quotes !== undefined ? params.quotes : book.Quotes ?? "",
    });
  }

  const nextReadingStatus =
    readingMirror?.ReadingStatus ?? book.ReadingStatus ?? "unread";
  const leaveReadingQueue =
    nextReadingStatus === "read" || nextReadingStatus === "reading";
  const becomingReading =
    nextReadingStatus === "reading" &&
    (book.ReadingStatus ?? "unread") !== "reading";

  const acquisitionTouched =
    params.acquiredDate !== undefined ||
    params.purchasePriceAmount !== undefined ||
    params.bookstore !== undefined ||
    params.isGift !== undefined ||
    params.giftFrom !== undefined;
  const leaveIsGift =
    params.isGift !== undefined ? params.isGift : !!book.IsGift;
  const leaveGiftFrom =
    params.giftFrom !== undefined
      ? params.giftFrom.trim()
      : book.GiftFrom ?? "";
  const leaveBookstore = leaveIsGift
    ? ""
    : params.bookstore !== undefined
      ? params.bookstore.trim()
      : book.Bookstore ?? "";
  const leaveAcquiredDate =
    params.acquiredDate !== undefined
      ? params.acquiredDate.trim().slice(0, 10)
      : book.AcquiredDate ?? "";
  const leavePurchasePrice = leaveIsGift
    ? null
    : params.purchasePriceAmount !== undefined
      ? parseMoneyAmount(params.purchasePriceAmount)
      : book.PurchasePriceAmount ?? null;
  const hasAcquisitionInfo =
    leaveIsGift ||
    !!leaveGiftFrom ||
    !!leaveBookstore ||
    !!leaveAcquiredDate ||
    leavePurchasePrice != null;
  const leavePurchaseQueue =
    acquisitionTouched &&
    hasAcquisitionInfo &&
    book.PurchaseQueuePriority != null;

  await db
    .update(books)
    .set({
      Title: titles.title,
      TitleFa: titles.titleFa,
      TitleEn: titles.titleEn,
      TitleOriginal: titles.titleOriginal,
      Author: nextAuthor,
      WorkID:
        params.workID !== undefined
          ? params.workID.trim() || book.WorkID || params.bookID
          : book.WorkID || params.bookID,
      Publisher:
        params.publisher !== undefined
          ? params.publisher.trim()
          : book.Publisher,
      Translator:
        params.translator !== undefined
          ? params.translator.trim()
          : book.Translator,
      ISBN:
        params.isbn !== undefined
          ? params.isbn.replace(/\s+/g, "").trim()
          : book.ISBN,
      PublishYear:
        params.publishYear !== undefined
          ? params.publishYear.trim()
          : book.PublishYear,
      Language:
        params.language !== undefined
          ? normalizeLanguageCode(params.language, DEFAULT_LANGUAGE_CODE)
          : book.Language,
      OriginalLanguage:
        params.originalLanguage !== undefined
          ? normalizeLanguageCode(
              params.originalLanguage,
              DEFAULT_LANGUAGE_CODE,
            )
          : (book.OriginalLanguage ?? book.Language ?? DEFAULT_LANGUAGE_CODE),
      SourceLanguage:
        params.sourceLanguage !== undefined
          ? params.sourceLanguage.trim()
            ? normalizeLanguageCode(params.sourceLanguage, DEFAULT_LANGUAGE_CODE)
            : ""
          : (book.SourceLanguage ?? ""),
      IsTranslation:
        params.isTranslation !== undefined
          ? !!params.isTranslation
          : !!book.IsTranslation,
      EditionNote:
        params.editionNote !== undefined
          ? params.editionNote.trim()
          : book.EditionNote,
      Description:
        params.description !== undefined
          ? params.description.trim()
          : book.Description,
      ...(await (async () => {
        if (params.bookTypeID === undefined && params.workKind === undefined) {
          return {
            BookTypeID: book.BookTypeID ?? "",
            WorkKind: book.WorkKind ?? "general",
          };
        }
        const resolved = await resolveBookTypeRef({
          bookTypeID: params.bookTypeID,
          workKind: params.workKind,
        });
        if (!resolved) {
          return {
            BookTypeID: book.BookTypeID ?? "",
            WorkKind: book.WorkKind ?? "general",
          };
        }
        return {
          BookTypeID: resolved.BookTypeID,
          WorkKind: resolved.WorkKind || book.WorkKind || "general",
        };
      })()),
      ...(await (async () => {
        if (
          params.mainCategoryID === undefined &&
          params.subCategoryID === undefined
        ) {
          return {
            MainCategoryID: book.MainCategoryID ?? null,
            SubCategoryID: book.SubCategoryID ?? null,
            PrimaryCategory:
              params.primaryCategory !== undefined
                ? params.primaryCategory.trim()
                : book.PrimaryCategory ?? "",
            TopicsJson:
              params.topics !== undefined
                ? serializeStringList(params.topics)
                : book.TopicsJson ?? "[]",
          };
        }
        const mainID =
          params.mainCategoryID !== undefined
            ? params.mainCategoryID
            : (book.MainCategoryID ?? null);
        let subID =
          params.subCategoryID !== undefined
            ? params.subCategoryID
            : (book.SubCategoryID ?? null);
        if (
          params.mainCategoryID !== undefined &&
          params.subCategoryID === undefined &&
          subID
        ) {
          const sub = await getCategory(subID);
          if (!sub || sub.ParentCategoryID !== mainID) subID = null;
        }
        const resolved = await resolveSubjectPair({
          mainCategoryID: mainID,
          subCategoryID: subID,
          requireActive: false,
        });
        return {
          MainCategoryID: resolved.MainCategoryID,
          SubCategoryID: resolved.SubCategoryID,
          PrimaryCategory: resolved.MainTitle,
          TopicsJson: resolved.SubTitle
            ? serializeStringList([resolved.SubTitle])
            : "[]",
        };
      })()),
      // GenresJson is refreshed by replaceBookGenres when genreIDs/genres are provided.
      GenresJson: book.GenresJson ?? "[]",
      // KeywordsJson is synced from BookKeywords after M2M write when keywordIDs/keywords change.
      KeywordsJson:
        params.keywordIDs === undefined && params.keywords !== undefined
          ? serializeStringList(params.keywords)
          : book.KeywordsJson ?? "[]",
      PrintRun:
        params.printRun !== undefined
          ? params.printRun.trim()
          : book.PrintRun ?? "",
      EditionNumber:
        params.editionNumber !== undefined
          ? params.editionNumber.trim()
          : book.EditionNumber ?? "",
      VolumeNumber:
        params.volumeNumber !== undefined
          ? params.volumeNumber.trim()
          : book.VolumeNumber ?? "",
      TotalVolumes:
        params.totalVolumes !== undefined
          ? params.totalVolumes.trim()
          : book.TotalVolumes ?? "",
      IsSetPrice:
        params.isSetPrice !== undefined
          ? !!params.isSetPrice
          : !!book.IsSetPrice,
      CoverPriceAmount:
        params.coverPriceAmount !== undefined
          ? parseMoneyAmount(params.coverPriceAmount)
          : book.CoverPriceAmount ?? null,
      CoverPriceCurrency:
        params.coverPriceCurrency !== undefined
          ? moneyCurrencyOrDefault(params.coverPriceCurrency)
          : moneyCurrencyOrDefault(book.CoverPriceCurrency),
      BookFormat:
        params.bookFormat !== undefined
          ? params.bookFormat.trim() || "print"
          : book.BookFormat || "print",
      BindingType:
        params.bindingType !== undefined
          ? params.bindingType.trim() || "paperback"
          : book.BindingType || "paperback",
      IsSlipcase:
        params.isSlipcase !== undefined
          ? !!params.isSlipcase
          : !!book.IsSlipcase,
      TrimSize:
        params.trimSize !== undefined
          ? params.trimSize.trim()
          : book.TrimSize ?? "",
      PageCount: pageCountRaw,
      DurationMinutes:
        params.durationMinutes !== undefined
          ? params.durationMinutes
          : book.DurationMinutes ?? null,
      AcquiredDate:
        params.acquiredDate !== undefined
          ? params.acquiredDate.trim().slice(0, 10)
          : book.AcquiredDate ?? "",
      PurchasePriceAmount: (() => {
        const isGift =
          params.isGift !== undefined ? params.isGift : !!book.IsGift;
        if (isGift) return null;
        return params.purchasePriceAmount !== undefined
          ? parseMoneyAmount(params.purchasePriceAmount)
          : book.PurchasePriceAmount ?? null;
      })(),
      PurchasePriceCurrency:
        params.purchasePriceCurrency !== undefined
          ? moneyCurrencyOrDefault(params.purchasePriceCurrency)
          : moneyCurrencyOrDefault(book.PurchasePriceCurrency),
      Bookstore: (() => {
        const isGift =
          params.isGift !== undefined ? params.isGift : !!book.IsGift;
        if (isGift) return "";
        return params.bookstore !== undefined
          ? params.bookstore.trim()
          : book.Bookstore ?? "";
      })(),
      IsGift:
        params.isGift !== undefined ? params.isGift : !!book.IsGift,
      GiftFrom: (() => {
        const isGift =
          params.isGift !== undefined ? params.isGift : !!book.IsGift;
        if (!isGift) return "";
        return params.giftFrom !== undefined
          ? params.giftFrom.trim()
          : book.GiftFrom ?? "";
      })(),
      StorageLocation:
        params.storageLocation !== undefined
          ? params.storageLocation.trim()
          : book.StorageLocation ?? "",
      PhysicalCondition:
        params.physicalCondition !== undefined
          ? params.physicalCondition.trim()
          : book.PhysicalCondition ?? "",
      PersonalNote:
        params.personalNote !== undefined
          ? params.personalNote.trim()
          : book.PersonalNote ?? "",
      RelatedLinks:
        params.relatedLinks !== undefined
          ? params.relatedLinks.trim() || "[]"
          : book.RelatedLinks ?? "[]",
      CoverColor:
        params.coverColor !== undefined
          ? normalizeCoverColor(params.coverColor)
          : book.CoverColor ?? "",
      MasterpieceTier:
        params.masterpieceTier !== undefined
          ? normalizeHonorTier(params.masterpieceTier)
          : normalizeHonorTier(book.MasterpieceTier),
      Characters:
        params.characters !== undefined
          ? params.characters.trim()
          : book.Characters ?? "",
      PlotSummary:
        params.plotSummary !== undefined
          ? params.plotSummary.trim()
          : book.PlotSummary ?? "",
      ReaderTakeaways:
        params.readerTakeaways !== undefined
          ? params.readerTakeaways.trim()
          : book.ReaderTakeaways ?? "",
      LastingImpression:
        params.lastingImpression !== undefined
          ? params.lastingImpression.trim()
          : book.LastingImpression ?? "",
      PersonalEvaluation:
        params.personalEvaluation !== undefined
          ? params.personalEvaluation.trim()
          : book.PersonalEvaluation ?? "",
      ChapterCount:
        params.chapterCount !== undefined
          ? parseMoneyAmount(params.chapterCount)
          : book.ChapterCount ?? null,
      StudyIntro:
        params.studyIntro !== undefined
          ? params.studyIntro.trim()
          : book.StudyIntro ?? "",
      CoreIdea:
        params.coreIdea !== undefined ? params.coreIdea.trim() : book.CoreIdea ?? "",
      StudyCritique:
        params.studyCritique !== undefined
          ? params.studyCritique.trim()
          : book.StudyCritique ?? "",
      StudyConclusion:
        params.studyConclusion !== undefined
          ? params.studyConclusion.trim()
          : book.StudyConclusion ?? "",
      ...(readingMirror
        ? {
            ReadingStatus: readingMirror.ReadingStatus,
            ReadingStartedAt: readingMirror.ReadingStartedAt,
            ReadingFinishedAt: readingMirror.ReadingFinishedAt,
            ReadingProgressPercent: readingMirror.ReadingProgressPercent,
            UserRating: readingMirror.UserRating,
            ReadingNotes: readingMirror.ReadingNotes,
            Quotes: readingMirror.Quotes,
          }
        : {}),
      ...(leaveReadingQueue ? { QueuePriority: null } : {}),
      ...(leavePurchaseQueue
        ? {
            PurchaseQueuePriority: null,
            PurchasedDateTime: book.PurchasedDateTime ?? now,
          }
        : {}),
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, params.bookID));

  if (becomingReading || leavePurchaseQueue) {
    await ensureShelvedOnDefaultLibrary({
      bookID: params.bookID,
      actorUserID: params.actorUserID,
      preferredShelfID: params.preferredShelfID,
    });
  }

  if (
    params.mainCategoryID !== undefined ||
    params.subCategoryID !== undefined
  ) {
    const refreshed = await db
      .select({
        MainCategoryID: books.MainCategoryID,
        SubCategoryID: books.SubCategoryID,
        PrimaryCategory: books.PrimaryCategory,
        TopicsJson: books.TopicsJson,
      })
      .from(books)
      .where(eq(books.BookID, params.bookID))
      .limit(1)
      .then((rows) => rows[0]);
    if (refreshed) {
      await syncBookSubjectFields({
        bookID: params.bookID,
        actorUserID: params.actorUserID,
        mainCategoryID: refreshed.MainCategoryID ?? null,
        subCategoryID: refreshed.SubCategoryID ?? null,
        mainTitle: refreshed.PrimaryCategory ?? "",
        subTitle: parseStringList(refreshed.TopicsJson)[0] ?? "",
      });
    }
  }

  const nextPublisher =
    params.publisher !== undefined
      ? params.publisher.trim()
      : book.Publisher;
  const nextTranslator =
    params.translator !== undefined
      ? params.translator.trim()
      : book.Translator;

  const nextIsGift =
    params.isGift !== undefined ? params.isGift : !!book.IsGift;
  const nextBookstore = nextIsGift
    ? ""
    : params.bookstore !== undefined
      ? params.bookstore.trim()
      : book.Bookstore ?? "";

  if (
    params.author !== undefined ||
    params.publisher !== undefined ||
    params.translator !== undefined ||
    params.bookstore !== undefined ||
    params.isGift !== undefined
  ) {
    await syncBookCredits({
      actorUserID: params.actorUserID,
      bookID: params.bookID,
      author: nextAuthor,
      translator: nextTranslator,
      publisher: nextPublisher,
      bookstore: nextBookstore,
    });
  }

  const nextGenreIDs = await normalizeIncomingGenreIDs({
    genreIDs: params.genreIDs,
    genres: params.genres,
  });
  if (nextGenreIDs !== undefined) {
    await replaceBookGenres({
      bookID: params.bookID,
      actorUserID: params.actorUserID,
      genreIDs: nextGenreIDs,
    });
  }

  if (params.keywordIDs !== undefined || params.keywords !== undefined) {
    const ids = await resolveKeywordIDsForBook({
      ownerUserID: params.actorUserID,
      keywordIDs: params.keywordIDs,
      legacyTerms: params.keywordIDs === undefined ? params.keywords : undefined,
    });
    await setBookKeywords(params.bookID, params.actorUserID, ids);
  }

  const detail = await getBookDetailForUser(
    params.actorUserID,
    params.bookID,
  );
  if (!detail) throw new Error("not_found");
  return detail;
}


export async function softDeleteBook(
  actorUserID: string,
  bookID: string,
): Promise<void> {
  const owned = await getOwnedBookForUser(actorUserID, bookID);
  if (!owned) throw new Error("not_found");
  const now = new Date().toISOString();
  await db
    .update(books)
    .set({
      IsActive: false,
      Purged: false,
      ShelfID: null,
      QueuePriority: null,
      PurchaseQueuePriority: null,
      ModifiedBy: actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, bookID));
}

export type DeletedBook = {
  BookID: string;
  Title: string;
  Author: string;
  LibraryID: string;
  LibraryName: string;
  CoverPath: string | null;
  CoverColor: string;
};

/** Books removed from libraries and waiting in the owner's deleted list. */
export async function listDeletedBooksForUser(
  ownerUserID: string,
): Promise<DeletedBook[]> {
  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      LibraryID: books.LibraryID,
      LibraryName: libraries.Name,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(libraries.OwnerUserID, ownerUserID),
        eq(libraries.IsActive, true),
        eq(books.IsActive, false),
        eq(books.Purged, false),
      ),
    )
    .orderBy(asc(books.Title));

  return rows.map((row) => ({
    BookID: row.BookID,
    Title: row.Title,
    Author: row.Author,
    LibraryID: row.LibraryID,
    LibraryName: row.LibraryName,
    CoverPath: row.CoverPath ?? null,
    CoverColor: row.CoverColor ?? "",
  }));
}

/**
 * Second delete. Hides the book from the user and keeps the database row.
 */
export async function purgeDeletedBook(
  actorUserID: string,
  bookID: string,
): Promise<void> {
  const row = await db
    .select({ book: books })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.BookID, bookID),
        eq(books.IsActive, false),
        eq(books.Purged, false),
        eq(libraries.OwnerUserID, actorUserID),
        eq(libraries.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (!row) throw new Error("not_found");
  const now = new Date().toISOString();
  await db
    .update(books)
    .set({
      Purged: true,
      IsActive: false,
      ModifiedBy: actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, bookID));
}

export async function updateBookCover(params: {
  bookID: string;
  actorUserID: string;
  coverPath: string | null;
}): Promise<BookDetail> {
  const book = await getOwnedBookForUser(params.actorUserID, params.bookID);
  if (!book) throw new Error("not_found");
  const now = new Date().toISOString();
  await db
    .update(books)
    .set({
      CoverPath: params.coverPath,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, params.bookID));
  const detail = await getBookDetailForUser(params.actorUserID, params.bookID);
  if (!detail) throw new Error("not_found");
  return detail;
}

export type LibraryExportPayload = {
  ExportedAt: string;
  LibraryID: string;
  LibraryName: string;
  Books: Array<{
    BookID: string;
    Title: string;
    Author: string;
    Publisher: string;
    Translator: string;
    ISBN: string;
    PublishYear: string;
    Language: string;
    EditionNote: string;
    Description: string;
    CoverPath: string | null;
    EnrichmentSource: string;
    ShelfID: string | null;
    ShelfName: string | null;
    ShelfSchemeID: string | null;
    ShelfSchemeName: string | null;
    ReadingStatus: string;
    QueuePriority: number | null;
  }>;
};

export async function exportLibraryForUser(
  ownerUserID: string,
  libraryID: string,
): Promise<LibraryExportPayload | null> {
  const library = await db
    .select()
    .from(libraries)
    .where(
      and(
        eq(libraries.LibraryID, libraryID),
        eq(libraries.OwnerUserID, ownerUserID),
        eq(libraries.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (!library) return null;

  const rows = await db
    .select({
      book: books,
      ShelfName: shelves.Name,
      ShelfSchemeID: shelves.ShelfSchemeID,
      ShelfSchemeName: shelfSchemes.Name,
    })
    .from(books)
    .leftJoin(shelves, eq(shelves.ShelfID, books.ShelfID))
    .leftJoin(
      shelfSchemes,
      eq(shelfSchemes.ShelfSchemeID, shelves.ShelfSchemeID),
    )
    .where(and(eq(books.LibraryID, libraryID), eq(books.IsActive, true)))
    .orderBy(asc(books.Title));

  return {
    ExportedAt: new Date().toISOString(),
    LibraryID: library.LibraryID,
    LibraryName: library.Name,
    Books: rows.map((r) => ({
      BookID: r.book.BookID,
      Title: r.book.Title,
      Author: r.book.Author,
      Publisher: r.book.Publisher ?? "",
      Translator: r.book.Translator ?? "",
      ISBN: r.book.ISBN ?? "",
      PublishYear: r.book.PublishYear ?? "",
      Language: r.book.Language ?? "",
      EditionNote: r.book.EditionNote ?? "",
      Description: r.book.Description ?? "",
      CoverPath: r.book.CoverPath ?? null,
      EnrichmentSource: r.book.EnrichmentSource ?? "",
      ShelfID: r.book.ShelfID ?? null,
      ShelfName: r.ShelfName ?? null,
      ShelfSchemeID: r.ShelfSchemeID ?? null,
      ShelfSchemeName: r.ShelfSchemeName ?? null,
      ReadingStatus: r.book.ReadingStatus ?? "unread",
      QueuePriority: r.book.QueuePriority ?? null,
    })),
  };
}

export async function updateBookReading(params: {
  bookID: string;
  actorUserID: string;
  readingStatus?: BookReadingStatus;
  queue?: "add" | "remove" | "up" | "down";
}): Promise<Book> {
  const book = await getOwnedBookForUser(params.actorUserID, params.bookID);
  if (!book) throw new Error("not_found");

  const now = new Date().toISOString();
  let readingStatus = book.ReadingStatus ?? "unread";
  let queuePriority = book.QueuePriority;

  if (params.readingStatus) {
    readingStatus = params.readingStatus;
  }

  // Starting or finishing reading leaves the reading queue automatically.
  const becomingReading =
    readingStatus === "reading" &&
    (book.ReadingStatus ?? "unread") !== "reading";
  if (readingStatus === "read" || readingStatus === "reading") {
    queuePriority = null;
  }

  if (params.queue === "remove") {
    queuePriority = null;
  } else if (params.queue === "add") {
    if (queuePriority === null || queuePriority === undefined) {
      const max = await db
        .select({
          max: sql<number>`coalesce(max(${books.QueuePriority}), -1)`,
        })
        .from(books)
        .where(
          and(
            eq(books.LibraryID, book.LibraryID),
            eq(books.IsActive, true),
            isNotNull(books.QueuePriority),
          ),
        )
        .then((rows) => Number(rows[0]?.max ?? -1));
      queuePriority = max + 1;
      // Stay on the queue status — do not auto-flip to "reading".
    }
  } else if (params.queue === "up" || params.queue === "down") {
    const queue = await listReadingQueue(book.LibraryID);
    const index = queue.findIndex((b) => b.BookID === book.BookID);
    if (index >= 0) {
      const swapWith = params.queue === "up" ? index - 1 : index + 1;
      if (swapWith >= 0 && swapWith < queue.length) {
        const a = queue[index]!;
        const b = queue[swapWith]!;
        await db
          .update(books)
          .set({
            QueuePriority: b.QueuePriority,
            ModifiedBy: params.actorUserID,
            ModifiedDateTime: now,
          })
          .where(eq(books.BookID, a.BookID));
        await db
          .update(books)
          .set({
            QueuePriority: a.QueuePriority,
            ModifiedBy: params.actorUserID,
            ModifiedDateTime: now,
          })
          .where(eq(books.BookID, b.BookID));
        const refreshed = await getOwnedBookForUser(
          params.actorUserID,
          params.bookID,
        );
        if (!refreshed) throw new Error("not_found");
        return refreshed;
      }
    }
  }

  await db
    .update(books)
    .set({
      ReadingStatus: readingStatus,
      QueuePriority: queuePriority,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, params.bookID));

  if (becomingReading) {
    await ensureShelvedOnDefaultLibrary({
      bookID: params.bookID,
      actorUserID: params.actorUserID,
    });
  }

  return {
    ...book,
    ReadingStatus: readingStatus,
    QueuePriority: queuePriority,
  };
}

export type SimilarBook = {
  BookID: string;
  Title: string;
  Author: string;
  Publisher: string;
  ISBN: string;
  EditionNote: string;
  PublishYear: string;
  ReadingStatus: string;
};

export async function findSimilarBooks(params: {
  libraryID: string;
  title: string;
  author?: string;
  isbn?: string;
  limit?: number;
}): Promise<SimilarBook[]> {
  const title = params.title.trim();
  if (title.length < 2 && !params.isbn?.trim()) return [];

  const limit = Math.min(12, Math.max(1, params.limit ?? 6));
  const clauses = [
    eq(books.LibraryID, params.libraryID),
    eq(books.IsActive, true),
  ];

  const isbn = params.isbn?.replace(/[-\s]/g, "").trim();
  if (isbn && isbn.length >= 10) {
    const match =
      title.length >= 2
        ? or(
            ilike(books.ISBN, `%${escapeLike(isbn)}%`),
            ilike(books.Title, `%${escapeLike(title)}%`),
          )
        : ilike(books.ISBN, `%${escapeLike(isbn)}%`);
    const rows = await db
      .select({
        BookID: books.BookID,
        Title: books.Title,
        Author: books.Author,
        Publisher: books.Publisher,
        ISBN: books.ISBN,
        EditionNote: books.EditionNote,
        PublishYear: books.PublishYear,
        ReadingStatus: books.ReadingStatus,
      })
      .from(books)
      .where(and(...clauses, match))
      .orderBy(asc(books.Title))
      .limit(limit);
    return rows.map((r) => ({
      ...r,
      Publisher: r.Publisher ?? "",
      ISBN: r.ISBN ?? "",
      EditionNote: r.EditionNote ?? "",
      PublishYear: r.PublishYear ?? "",
      ReadingStatus: r.ReadingStatus ?? "unread",
    }));
  }

  const pattern = `%${escapeLike(title)}%`;
  const author = params.author?.trim();
  const where = author
    ? and(
        ...clauses,
        ilike(books.Title, pattern),
        ilike(books.Author, `%${escapeLike(author)}%`),
      )
    : and(...clauses, ilike(books.Title, pattern));
  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      Publisher: books.Publisher,
      ISBN: books.ISBN,
      EditionNote: books.EditionNote,
      PublishYear: books.PublishYear,
      ReadingStatus: books.ReadingStatus,
    })
    .from(books)
    .where(where)
    .orderBy(asc(books.Title))
    .limit(limit);

  return rows.map((r) => ({
    ...r,
    Publisher: r.Publisher ?? "",
    ISBN: r.ISBN ?? "",
    EditionNote: r.EditionNote ?? "",
    PublishYear: r.PublishYear ?? "",
    ReadingStatus: r.ReadingStatus ?? "unread",
  }));
}

export type CreateBookInput = {
  libraryID: string;
  actorUserID: string;
  /** Optional stable id, used when an Excel row names a book code that is not in the app yet. */
  bookID?: string;
  title: string;
  titleFa?: string;
  titleEn?: string;
  titleOriginal?: string;
  author?: string;
  publisher?: string;
  translator?: string;
  isbn?: string;
  publishYear?: string;
  language?: string;
  originalLanguage?: string;
  sourceLanguage?: string;
  isTranslation?: boolean;
  editionNote?: string;
  description?: string;
  bookTypeID?: string;
  workKind?: string;
  primaryCategory?: string;
  mainCategoryID?: string | null;
  subCategoryID?: string | null;
  genreIDs?: string[];
  genres?: string[];
  topics?: string[];
  keywords?: string[];
  keywordIDs?: string[];
  printRun?: string;
  editionNumber?: string;
  volumeNumber?: string;
  totalVolumes?: string;
  isSetPrice?: boolean;
  coverPriceAmount?: number | null | string;
  coverPriceCurrency?: string;
  bookFormat?: string;
  bindingType?: string;
  isSlipcase?: boolean;
  trimSize?: string;
  pageCount?: number | null | string;
  chapterCount?: number | null | string;
  durationMinutes?: number | null;
  acquiredDate?: string;
  purchasePriceAmount?: number | null | string;
  purchasePriceCurrency?: string;
  bookstore?: string;
  isGift?: boolean;
  giftFrom?: string;
  storageLocation?: string;
  physicalCondition?: string;
  personalNote?: string;
  relatedLinks?: string;
  readingStartedAt?: string;
  readingFinishedAt?: string;
  readingProgressPercent?: number;
  reread?: boolean;
  readingNotes?: string;
  quotes?: string;
  characters?: string;
  plotSummary?: string;
  readerTakeaways?: string;
  coverPath?: string | null;
  coverColor?: string;
  enrichmentSource?: string;
  shelfID?: string | null;
  readingStatus?: BookReadingStatus;
  userRating?: number | null;
  masterpieceTier?: string;
  workID?: string;
  addToQueue?: boolean;
  addToPurchaseQueue?: boolean;
  pastReadings?: Array<{ startedAt?: string; finishedAt?: string }>;
  /** Extra placements across owner libraries (defaults resolve server-side). */
  placements?: Array<{
    libraryID: string;
    shelfID?: string | null;
    schemeID?: string | null;
  }>;
};

export async function createBook(input: CreateBookInput): Promise<Book> {
  const titles = resolveBookTitles(input);
  if (!titles.title) throw new Error("title_required");
  const author = (input.author ?? "").trim();
  if (!author) throw new Error("author_required");

  const subject = await resolveSubjectPair({
    mainCategoryID: input.mainCategoryID,
    subCategoryID: input.subCategoryID,
    requireActive: true,
  });

  const now = new Date().toISOString();
  let queuePriority: number | null = null;
  if (input.addToQueue) {
    const max = await db
      .select({
        max: sql<number>`coalesce(max(${books.QueuePriority}), -1)`,
      })
      .from(books)
      .where(
        and(
          eq(books.LibraryID, input.libraryID),
          eq(books.IsActive, true),
          isNotNull(books.QueuePriority),
        ),
      )
      .then((rows) => Number(rows[0]?.max ?? -1));
    queuePriority = max + 1;
  }

  let purchaseQueuePriority: number | null = null;
  if (input.addToPurchaseQueue) {
    const max = await db
      .select({
        max: sql<number>`coalesce(max(${books.PurchaseQueuePriority}), -1)`,
      })
      .from(books)
      .where(
        and(
          eq(books.LibraryID, input.libraryID),
          eq(books.IsActive, true),
          isNotNull(books.PurchaseQueuePriority),
        ),
      )
      .then((rows) => Number(rows[0]?.max ?? -1));
    purchaseQueuePriority = max + 1;
  }

  const requestedID = (input.bookID ?? "").trim();
  if (
    requestedID &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      requestedID,
    )
  ) {
    throw new Error("invalid_book_id");
  }
  const bookID = requestedID || randomUUID();
  if (requestedID) {
    const taken = await db
      .select({ BookID: books.BookID })
      .from(books)
      .where(eq(books.BookID, requestedID))
      .limit(1)
      .then((rows) => rows[0]);
    if (taken) throw new Error("book_id_taken");
  }
  const workID = (input.workID ?? "").trim() || bookID;
  const isTranslation = !!input.isTranslation;
  const originalLanguage = normalizeLanguageCode(
    input.originalLanguage ?? DEFAULT_LANGUAGE_CODE,
  );
  const contentLanguage = isTranslation
    ? normalizeLanguageCode(
        input.language ?? DEFAULT_LANGUAGE_CODE,
        DEFAULT_LANGUAGE_CODE,
      )
    : normalizeLanguageCode(
        input.language ?? originalLanguage,
        originalLanguage,
      );
  const sourceLanguage = isTranslation
    ? normalizeLanguageCode(
        input.sourceLanguage || originalLanguage,
        originalLanguage,
      )
    : input.sourceLanguage
      ? normalizeLanguageCode(input.sourceLanguage, originalLanguage)
      : "";

  const bookTypeRef =
    (await resolveBookTypeRef({
      bookTypeID: input.bookTypeID,
      workKind: input.workKind,
    })) ?? { BookTypeID: "", WorkKind: "general" };

  await db.insert(books).values({
    BookID: bookID,
    LibraryID: input.libraryID,
    WorkID: workID,
    Title: titles.title,
    TitleFa: titles.titleFa,
    TitleEn: titles.titleEn,
    TitleOriginal: titles.titleOriginal,
    Author: author,
    Publisher: (input.publisher ?? "").trim(),
    Translator: (input.translator ?? "").trim(),
    ISBN: (input.isbn ?? "").replace(/\s+/g, "").trim(),
    PublishYear: (input.publishYear ?? "").trim(),
    Language: contentLanguage,
    OriginalLanguage: originalLanguage,
    SourceLanguage: sourceLanguage,
    IsTranslation: isTranslation,
    EditionNote: (input.editionNote ?? "").trim(),
    Description: (input.description ?? "").trim(),
    BookTypeID: bookTypeRef.BookTypeID,
    WorkKind: bookTypeRef.WorkKind || "general",
    MainCategoryID: subject.MainCategoryID,
    SubCategoryID: subject.SubCategoryID,
    PrimaryCategory:
      subject.MainTitle || (input.primaryCategory ?? "").trim(),
    GenresJson: "[]",
    TopicsJson: subject.SubTitle
      ? serializeStringList([subject.SubTitle])
      : serializeStringList(input.topics ?? []),
    KeywordsJson: serializeStringList(input.keywords ?? []),
    PrintRun: (input.printRun ?? "").trim(),
    EditionNumber: (input.editionNumber ?? "").trim(),
    VolumeNumber: (input.volumeNumber ?? "").trim(),
    TotalVolumes: (input.totalVolumes ?? "").trim(),
    IsSetPrice: !!input.isSetPrice,
    CoverPriceAmount: parseMoneyAmount(input.coverPriceAmount),
    CoverPriceCurrency: moneyCurrencyOrDefault(
      input.coverPriceCurrency ?? DEFAULT_CURRENCY,
    ),
    BookFormat: (input.bookFormat ?? "print").trim() || "print",
    BindingType: (input.bindingType ?? "paperback").trim() || "paperback",
    IsSlipcase: !!input.isSlipcase,
    TrimSize: (input.trimSize ?? "").trim(),
    PageCount: parseMoneyAmount(input.pageCount),
    ChapterCount: parseMoneyAmount(input.chapterCount),
    DurationMinutes: input.durationMinutes ?? null,
    AcquiredDate: (input.acquiredDate ?? "").trim().slice(0, 10),
    PurchasePriceAmount: input.isGift
      ? null
      : parseMoneyAmount(input.purchasePriceAmount),
    PurchasePriceCurrency: moneyCurrencyOrDefault(
      input.purchasePriceCurrency ?? DEFAULT_CURRENCY,
    ),
    Bookstore: input.isGift ? "" : (input.bookstore ?? "").trim(),
    IsGift: !!input.isGift,
    GiftFrom: input.isGift ? (input.giftFrom ?? "").trim() : "",
    StorageLocation: (input.storageLocation ?? "").trim(),
    PhysicalCondition: (input.physicalCondition ?? "").trim(),
    PersonalNote: (input.personalNote ?? "").trim(),
    RelatedLinks: (input.relatedLinks ?? "").trim() || "[]",
    Characters: (input.characters ?? "").trim(),
    PlotSummary: (input.plotSummary ?? "").trim(),
    ReaderTakeaways: (input.readerTakeaways ?? "").trim(),
    CoverPath: input.coverPath ?? null,
    CoverColor: normalizeCoverColor(input.coverColor),
    EnrichmentSource: (input.enrichmentSource ?? "").trim(),
    ShelfID: input.shelfID ?? null,
    ReadingStatus: input.readingStatus ?? "unread",
    ReadingStartedAt: "",
    ReadingFinishedAt: "",
    ReadingProgressPercent: 0,
    ReadingNotes: "",
    Quotes: "",
    UserRating: null,
    MasterpieceTier: normalizeHonorTier(input.masterpieceTier),
    QueuePriority: queuePriority,
    PurchaseQueuePriority: purchaseQueuePriority,
    IsActive: true,
    CreatedBy: input.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: input.actorUserID,
    ModifiedDateTime: now,
  });

  const readingMirror = await upsertActiveReadingRecord({
    bookID,
    actorUserID: input.actorUserID,
    status: input.readingStatus ?? "unread",
    startedAt: input.readingStartedAt ?? "",
    finishedAt: input.readingFinishedAt ?? "",
    progressPercent: input.readingProgressPercent ?? 0,
    rating: input.userRating ?? null,
    notes: input.readingNotes ?? "",
    quotes: input.quotes ?? "",
  });

  await insertPastReadings(bookID, input.actorUserID, input.pastReadings ?? []);

  await db
    .update(books)
    .set({
      ReadingStatus: readingMirror.ReadingStatus,
      ReadingStartedAt: readingMirror.ReadingStartedAt,
      ReadingFinishedAt: readingMirror.ReadingFinishedAt,
      ReadingProgressPercent: readingMirror.ReadingProgressPercent,
      UserRating: readingMirror.UserRating,
      ReadingNotes: readingMirror.ReadingNotes,
      Quotes: readingMirror.Quotes,
      ...(readingMirror.ReadingStatus === "read"
        ? { QueuePriority: null }
        : {}),
      ModifiedBy: input.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, bookID));

  await placeBookAcrossOwnerLibraries({
    bookID,
    actorUserID: input.actorUserID,
    homeLibraryID: input.libraryID,
    homeShelfID: input.shelfID ?? null,
    placements: input.placements,
  });

  await syncBookCredits({
    actorUserID: input.actorUserID,
    bookID,
    author,
    translator: (input.translator ?? "").trim(),
    publisher: (input.publisher ?? "").trim(),
    bookstore: input.isGift ? "" : (input.bookstore ?? "").trim(),
  });

  if (subject.MainCategoryID && subject.SubCategoryID) {
    await syncBookSubjectFields({
      bookID,
      actorUserID: input.actorUserID,
      mainCategoryID: subject.MainCategoryID,
      subCategoryID: subject.SubCategoryID,
      mainTitle: subject.MainTitle,
      subTitle: subject.SubTitle,
    });
  }

  const nextGenreIDs =
    (await normalizeIncomingGenreIDs({
      genreIDs: input.genreIDs,
      genres: input.genres,
    })) ?? [];
  if (nextGenreIDs.length > 0) {
    await replaceBookGenres({
      bookID,
      actorUserID: input.actorUserID,
      genreIDs: nextGenreIDs,
    });
  }

  if (input.keywordIDs !== undefined || input.keywords !== undefined) {
    const ids = await resolveKeywordIDsForBook({
      ownerUserID: input.actorUserID,
      keywordIDs: input.keywordIDs,
      legacyTerms: input.keywordIDs === undefined ? input.keywords : undefined,
    });
    await setBookKeywords(bookID, input.actorUserID, ids);
  }

  const created = await getOwnedBookForUser(input.actorUserID, bookID);
  if (!created) throw new Error("create_failed");
  return created;
}

export async function ensureLibraryCatalog(
  libraryID: string,
  actorUserID: string,
  schemeID?: string,
  /** Skip a second shelves round-trip when the caller already has them. */
  preloadedShelfIDs?: string[],
) {
  let shelfIDs = preloadedShelfIDs ?? [];
  if (schemeID && shelfIDs.length === 0) {
    const rows = await listSchemeShelves(schemeID);
    shelfIDs = rows.map((s) => s.ShelfID);
  }
  await ensureSampleBooks(libraryID, actorUserID, shelfIDs);

  // Do not auto-assign books with a null ShelfID onto shelves.
  // Queue-only / «بدون قفسه» books intentionally keep ShelfID null; putting
  // them back on the default shelf on every page load was the live bug.
}


export async function listPurchaseQueue(libraryID: string): Promise<QueueBook[]> {
  const rows = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      ReadingStatus: books.ReadingStatus,
      QueuePriority: books.PurchaseQueuePriority,
      CoverPath: books.CoverPath,
      CoverColor: books.CoverColor,
    })
    .from(books)
    .where(
      and(
        eq(books.LibraryID, libraryID),
        eq(books.IsActive, true),
        isNotNull(books.PurchaseQueuePriority),
      ),
    )
    .orderBy(asc(books.PurchaseQueuePriority), asc(books.Title));

  return rows
    .filter((r) => r.QueuePriority !== null)
    .map((r) => ({
      BookID: r.BookID,
      Title: r.Title,
      Author: r.Author,
      ReadingStatus: r.ReadingStatus ?? "unread",
      QueuePriority: r.QueuePriority as number,
      CoverPath: r.CoverPath ?? null,
      CoverColor: r.CoverColor ?? "",
    }));
}

export async function updateBookPurchaseQueue(params: {
  bookID: string;
  actorUserID: string;
  queue: "add" | "remove" | "up" | "down" | "bought";
}): Promise<Book> {
  const book = await getOwnedBookForUser(params.actorUserID, params.bookID);
  if (!book) throw new Error("not_found");
  const now = new Date().toISOString();
  let purchasePriority = book.PurchaseQueuePriority ?? null;
  let purchasedDateTime = book.PurchasedDateTime ?? null;

  if (params.queue === "remove" || params.queue === "bought") {
    purchasePriority = null;
    if (params.queue === "bought") {
      purchasedDateTime = now;
    }
  } else if (params.queue === "add") {
    if (purchasePriority === null || purchasePriority === undefined) {
      const max = await db
        .select({
          max: sql<number>`coalesce(max(${books.PurchaseQueuePriority}), -1)`,
        })
        .from(books)
        .where(
          and(
            eq(books.LibraryID, book.LibraryID),
            eq(books.IsActive, true),
            isNotNull(books.PurchaseQueuePriority),
          ),
        )
        .then((rows) => Number(rows[0]?.max ?? -1));
      purchasePriority = max + 1;
    }
  } else if (params.queue === "up" || params.queue === "down") {
    const queue = await listPurchaseQueue(book.LibraryID);
    const index = queue.findIndex((b) => b.BookID === book.BookID);
    if (index >= 0) {
      const swapWith = params.queue === "up" ? index - 1 : index + 1;
      if (swapWith >= 0 && swapWith < queue.length) {
        const a = queue[index]!;
        const b = queue[swapWith]!;
        await db
          .update(books)
          .set({
            PurchaseQueuePriority: b.QueuePriority,
            ModifiedBy: params.actorUserID,
            ModifiedDateTime: now,
          })
          .where(eq(books.BookID, a.BookID));
        await db
          .update(books)
          .set({
            PurchaseQueuePriority: a.QueuePriority,
            ModifiedBy: params.actorUserID,
            ModifiedDateTime: now,
          })
          .where(eq(books.BookID, b.BookID));
        const refreshed = await getOwnedBookForUser(
          params.actorUserID,
          params.bookID,
        );
        if (!refreshed) throw new Error("not_found");
        return refreshed;
      }
    }
  }

  await db
    .update(books)
    .set({
      PurchaseQueuePriority: purchasePriority,
      PurchasedDateTime: purchasedDateTime,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, params.bookID));

  return {
    ...book,
    PurchaseQueuePriority: purchasePriority,
    PurchasedDateTime: purchasedDateTime,
  };
}

export async function reorderQueue(params: {
  libraryID: string;
  actorUserID: string;
  kind: "reading" | "purchase";
  orderedBookIDs: string[];
}): Promise<void> {
  const now = new Date().toISOString();
  const field =
    params.kind === "purchase" ? "PurchaseQueuePriority" : "QueuePriority";
  for (let i = 0; i < params.orderedBookIDs.length; i++) {
    const bookID = params.orderedBookIDs[i]!;
    const owned = await getOwnedBookForUser(params.actorUserID, bookID);
    if (!owned || owned.LibraryID !== params.libraryID) continue;
    if (field === "PurchaseQueuePriority") {
      await db
        .update(books)
        .set({
          PurchaseQueuePriority: i,
          ModifiedBy: params.actorUserID,
          ModifiedDateTime: now,
        })
        .where(eq(books.BookID, bookID));
    } else {
      await db
        .update(books)
        .set({
          QueuePriority: i,
          ModifiedBy: params.actorUserID,
          ModifiedDateTime: now,
        })
        .where(eq(books.BookID, bookID));
    }
  }
}
