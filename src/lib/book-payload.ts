import { z } from "zod";
import { getCoverColor } from "@/lib/catalogs/cover-colors";
import { BOOK_READING_STATUSES } from "@/lib/db/schema";

const stringList = z.array(z.string().max(120)).max(40).optional();

/** Shared create/update book field schema (optional fields for PATCH). */
export const bookFieldsSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  titleFa: z.string().max(300).optional(),
  titleEn: z.string().max(300).optional(),
  titleOriginal: z.string().max(300).optional(),
  author: z.string().max(300).optional(),
  publisher: z.string().max(300).optional(),
  translator: z.string().max(300).optional(),
  isbn: z.string().max(40).optional(),
  publishYear: z.string().max(20).optional(),
  language: z.string().max(20).optional(),
  originalLanguage: z.string().max(20).optional(),
  sourceLanguage: z.string().max(20).optional(),
  isTranslation: z.boolean().optional(),
  editionNote: z.string().max(300).optional(),
  description: z.string().max(8000).optional(),
  /** Canonical FK to BookTypes; preferred over workKind. */
  bookTypeID: z.string().max(64).optional(),
  /** Legacy / denormalized BookTypeCode (kept for older clients). */
  workKind: z.string().max(64).optional(),
  /** @deprecated Prefer mainCategoryID; kept for legacy clients. */
  primaryCategory: z.string().max(80).optional(),
  mainCategoryID: z.string().max(64).nullable().optional(),
  subCategoryID: z.string().max(64).nullable().optional(),
  /** Preferred: GenreIDs from the Genre catalog (M2M). */
  genreIDs: z.array(z.string().min(1).max(80)).max(40).optional(),
  /** Legacy: catalog keys or free titles; resolved server-side when genreIDs absent. */
  genres: stringList,
  topics: stringList,
  /** Legacy free-form keyword strings (migrated to Term + empty Meaning). */
  keywords: stringList,
  /** Preferred: KeywordIDs from the Keywords directory (term+meaning identity). */
  keywordIDs: z.array(z.string().uuid()).max(40).optional(),
  printRun: z.string().max(40).optional(),
  editionNumber: z.string().max(40).optional(),
  volumeNumber: z.string().max(40).optional(),
  totalVolumes: z.string().max(40).optional(),
  /** Volume-1 set/series cover price applies to later volumes. */
  isSetPrice: z.boolean().optional(),
  coverPriceAmount: z.union([z.number(), z.string(), z.null()]).optional(),
  coverPriceCurrency: z.string().max(8).optional(),
  bookFormat: z.string().max(40).optional(),
  bindingType: z.string().max(40).optional(),
  isSlipcase: z.boolean().optional(),
  trimSize: z.string().max(40).optional(),
  pageCount: z.union([z.number(), z.string(), z.null()]).optional(),
  chapterCount: z.union([z.number(), z.string(), z.null()]).optional(),
  durationMinutes: z.number().int().min(0).max(100000).nullable().optional(),
  acquiredDate: z.string().max(12).optional(),
  purchasePriceAmount: z.union([z.number(), z.string(), z.null()]).optional(),
  purchasePriceCurrency: z.string().max(8).optional(),
  bookstore: z.string().max(300).optional(),
  isGift: z.boolean().optional(),
  giftFrom: z.string().max(800).optional(),
  storageLocation: z.string().max(300).optional(),
  physicalCondition: z.string().max(40).optional(),
  personalNote: z.string().max(8000).optional(),
  readingStartedAt: z.string().max(12).optional(),
  readingFinishedAt: z.string().max(12).optional(),
  readingProgressPercent: z.number().int().min(0).max(100).optional(),
  reread: z.boolean().optional(),
  readingNotes: z.string().max(8000).optional(),
  quotes: z.string().max(8000).optional(),
  characters: z.string().max(8000).optional(),
  plotSummary: z.string().max(8000).optional(),
  readerTakeaways: z.string().max(8000).optional(),
  lastingImpression: z.string().max(8000).optional(),
  personalEvaluation: z.string().max(8000).optional(),
  studyIntro: z.string().max(8000).optional(),
  coreIdea: z.string().max(8000).optional(),
  studyCritique: z.string().max(8000).optional(),
  studyConclusion: z.string().max(8000).optional(),
  readingStatus: z.enum(BOOK_READING_STATUSES).optional(),
  masterpieceTier: z.enum(["", "gold", "silver", "bronze"]).optional(),
  userRating: z
    .union([
      z
        .number()
        .min(0)
        .max(10)
        .refine((n) => Math.abs(n * 2 - Math.round(n * 2)) < 1e-9, {
          message: "rating_step",
        }),
      z.null(),
    ])
    .optional(),
  workID: z.string().max(64).optional(),
  coverPath: z.string().max(200).nullable().optional(),
  coverColor: z
    .string()
    .max(40)
    .refine((value) => {
      const id = value.trim();
      return id === "" || getCoverColor(id) !== null;
    }, { message: "invalid_cover_color" })
    .optional(),
  enrichmentSource: z.string().max(120).optional(),
  relatedLinks: z.string().max(8000).optional(),
});

export const createBookBodySchema = bookFieldsSchema.extend({
  libraryID: z.string().uuid(),
  title: z.string().min(1).max(300),
  author: z.string().min(1).max(300),
  shelfID: z.string().uuid().nullable().optional(),
  addToQueue: z.boolean().optional(),
  addToPurchaseQueue: z.boolean().optional(),
  /** When true with totalVolumes N>1, create N copies (VolumeNumber 1..N). */
  createAllVolumes: z.boolean().optional(),
  pastReadings: z
    .array(
      z.object({
        startedAt: z.string().max(12).optional(),
        finishedAt: z.string().max(12).optional(),
      }),
    )
    .max(20)
    .optional(),
  placements: z
    .array(
      z.object({
        libraryID: z.string().uuid(),
        shelfID: z.string().uuid().nullable().optional(),
        schemeID: z.string().uuid().nullable().optional(),
      }),
    )
    .optional(),
});
