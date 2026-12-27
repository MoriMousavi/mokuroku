import ExcelJS from "exceljs";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  BINDING_TYPES,
  BOOK_FORMATS,
  LEGACY_PHYSICAL_CONDITIONS,
  PHYSICAL_CONDITIONS,
  READING_STATUSES,
  TRIM_SIZES,
  catalogLabel,
  parseStringList,
  type CatalogOption,
} from "@/lib/catalogs/book-catalogs";
import {
  BOOK_EXCEL_FIELDS,
  type BookExcelFieldKey,
  resolveBookExcelHeader,
} from "@/lib/book-excel-fields";
import { listBookTypes } from "@/lib/book-types";
import { createBook, updateBookFields } from "@/lib/books";
import { listCategories } from "@/lib/categories";
import { db } from "@/lib/db";
import { books, type Book } from "@/lib/db/schema";
import { jalaliToIso, toIsoDate } from "@/lib/dates/jalali";
import { ensureDefaultLibrary, listOwnerLibraries } from "@/lib/libraries";
import { ISO_639_1_LANGUAGES, languageLabelFa } from "@/lib/languages";
import { normalizeNameKey } from "@/lib/name-key";

export const BOOK_EXCEL_MAX_BYTES = 5 * 1024 * 1024;
export const BOOK_EXCEL_MAX_ROWS = 4000;
export const BOOK_EXCEL_MAX_COLS = 80;
const MAX_CELL = 8000;

const HONOR_OPTIONS: CatalogOption[] = [
  { value: "gold", labelFa: "طلا", labelEn: "Gold" },
  { value: "silver", labelFa: "نقره", labelEn: "Silver" },
  { value: "bronze", labelFa: "برنز", labelEn: "Bronze" },
];

const BOOL_TRUE = new Set(["1", "true", "yes", "بله", "آری", "هست"]);
const BOOL_FALSE = new Set(["0", "false", "no", "خیر", "نه", "نیست"]);

export type BookExcelImportResult = {
  UpdatedCount: number;
  CreatedCount: number;
  UnchangedCount: number;
  SkippedCount: number;
  Messages: string[];
};

type OwnerBook = Book & { LibraryName: string };

function latinDigits(raw: string): string {
  return raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (typeof value === "string") return value.replace(/^\uFEFF/, "").trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "بله" : "خیر";
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return toIsoDate(
      value.getUTCFullYear(),
      value.getUTCMonth() + 1,
      value.getUTCDate(),
    );
  }
  if (typeof value === "object") {
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText
        .map((part) => part.text ?? "")
        .join("")
        .trim();
    }
    if ("text" in value && typeof value.text === "string") {
      return value.text.trim();
    }
    if ("result" in value) {
      return cellText(value.result as ExcelJS.CellValue);
    }
    if ("hyperlink" in value && "text" in value) {
      return String(value.text ?? "").trim();
    }
  }
  return "";
}

function stripFormulaGuard(value: string): string {
  return value.startsWith("'") ? value.slice(1) : value;
}

function guardFormula(value: string): string {
  if (/^[=+\-@]/.test(value)) return `'${value}`;
  return value;
}

function splitList(raw: string): string[] {
  return raw
    .split(/[،,;|]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 40);
}

function parseBool(raw: string): boolean | null {
  const key = latinDigits(raw).trim().toLocaleLowerCase("fa");
  if (BOOL_TRUE.has(key)) return true;
  if (BOOL_FALSE.has(key)) return false;
  return null;
}

function resolveCatalog(
  options: readonly CatalogOption[],
  raw: string,
): string | null {
  const key = normalizeNameKey(raw);
  if (!key) return null;
  for (const option of options) {
    if (
      normalizeNameKey(option.value) === key ||
      normalizeNameKey(option.labelFa) === key ||
      normalizeNameKey(option.labelEn) === key
    ) {
      return option.value;
    }
  }
  return null;
}

function resolveLanguage(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const byCode = ISO_639_1_LANGUAGES.find((item) => item.code === lower);
  if (byCode) return byCode.code;
  const key = normalizeNameKey(trimmed);
  const byName = ISO_639_1_LANGUAGES.find(
    (item) =>
      normalizeNameKey(item.nameFa) === key ||
      normalizeNameKey(item.nameEn) === key,
  );
  return byName?.code ?? null;
}

function parseDate(raw: string): string | null {
  const text = latinDigits(raw).trim().replace(/[./]/g, "-");
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (year >= 1700 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return toIsoDate(year, month, day);
    }
    if (year >= 1200 && year < 1700) {
      return jalaliToIso(year, month, day);
    }
  }
  return null;
}

function parseIntCell(
  raw: string,
  min: number,
  max: number,
): number | null | "invalid" {
  const digits = latinDigits(raw).replace(/[^\d-]/g, "");
  if (!digits) return "invalid";
  const n = Number(digits);
  if (!Number.isInteger(n) || n < min || n > max) return "invalid";
  return n;
}

function parseRating(raw: string): number | null | "invalid" {
  const text = latinDigits(raw).trim().replace(",", ".");
  if (!text) return "invalid";
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0 || n > 10) return "invalid";
  if (Math.abs(n * 2 - Math.round(n * 2)) > 1e-9) return "invalid";
  return n;
}

function isbnDigits(raw: string): string {
  return latinDigits(raw).replace(/\D/g, "");
}

const BOOK_CODE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isBookCode(value: string): boolean {
  return BOOK_CODE.test(value.trim());
}

function identityKey(book: {
  Title: string;
  Author: string;
  VolumeNumber: string;
  Publisher: string;
  PublishYear: string;
}): string {
  return [
    normalizeNameKey(book.Title),
    normalizeNameKey(book.Author),
    latinDigits(book.VolumeNumber).trim(),
    normalizeNameKey(book.Publisher),
    latinDigits(book.PublishYear).trim(),
  ].join("|");
}

async function listOwnerBooks(ownerUserID: string): Promise<OwnerBook[]> {
  const owned = await listOwnerLibraries(ownerUserID);
  if (owned.length === 0) return [];
  const libraryIDs = owned.map((lib) => lib.LibraryID);
  const names = new Map(owned.map((lib) => [lib.LibraryID, lib.Name]));
  const rows = await db
    .select()
    .from(books)
    .where(and(inArray(books.LibraryID, libraryIDs), eq(books.IsActive, true)))
    .orderBy(asc(books.Title));
  return rows.map((row) => ({
    ...row,
    LibraryName: names.get(row.LibraryID) ?? "",
  }));
}

function exportValue(
  book: OwnerBook,
  key: BookExcelFieldKey,
  extras: {
    SubCategoryTitle: string;
    WorkKindLabel: string;
  },
): string {
  switch (key) {
    case "BookID":
      return book.BookID;
    case "LibraryName":
      return book.LibraryName;
    case "Title":
      return book.TitleFa || book.Title;
    case "TitleEn":
      return book.TitleEn ?? "";
    case "TitleOriginal":
      return book.TitleOriginal ?? "";
    case "Author":
      return book.Author ?? "";
    case "Translator":
      return book.Translator ?? "";
    case "Publisher":
      return book.Publisher ?? "";
    case "ISBN":
      return book.ISBN ?? "";
    case "PublishYear":
      return book.PublishYear ?? "";
    case "Language":
      return languageLabelFa(book.Language) || book.Language || "";
    case "OriginalLanguage":
      return languageLabelFa(book.OriginalLanguage) || book.OriginalLanguage || "";
    case "SourceLanguage":
      return book.SourceLanguage
        ? languageLabelFa(book.SourceLanguage) || book.SourceLanguage
        : "";
    case "IsTranslation":
      return book.IsTranslation ? "بله" : "خیر";
    case "EditionNote":
      return book.EditionNote ?? "";
    case "Description":
      return book.Description ?? "";
    case "WorkKind":
      return extras.WorkKindLabel;
    case "PrimaryCategory":
      return book.PrimaryCategory ?? "";
    case "SubCategoryTitle":
      return extras.SubCategoryTitle;
    case "Genres":
      return parseStringList(book.GenresJson).join("، ");
    case "Keywords":
      return parseStringList(book.KeywordsJson).join("، ");
    case "PrintRun":
      return book.PrintRun ?? "";
    case "EditionNumber":
      return book.EditionNumber ?? "";
    case "VolumeNumber":
      return book.VolumeNumber ?? "";
    case "TotalVolumes":
      return book.TotalVolumes ?? "";
    case "IsSetPrice":
      return book.IsSetPrice ? "بله" : "خیر";
    case "CoverPriceAmount":
      return book.CoverPriceAmount == null ? "" : String(book.CoverPriceAmount);
    case "BookFormat":
      return catalogLabel(BOOK_FORMATS, book.BookFormat);
    case "BindingType":
      return catalogLabel(BINDING_TYPES, book.BindingType);
    case "IsSlipcase":
      return book.IsSlipcase ? "بله" : "خیر";
    case "TrimSize":
      return book.TrimSize ? catalogLabel(TRIM_SIZES, book.TrimSize) : "";
    case "PageCount":
      return book.PageCount == null ? "" : String(book.PageCount);
    case "ChapterCount":
      return book.ChapterCount == null ? "" : String(book.ChapterCount);
    case "DurationMinutes":
      return book.DurationMinutes == null ? "" : String(book.DurationMinutes);
    case "AcquiredDate":
      return book.AcquiredDate ?? "";
    case "PurchasePriceAmount":
      return book.PurchasePriceAmount == null
        ? ""
        : String(book.PurchasePriceAmount);
    case "Bookstore":
      return book.Bookstore ?? "";
    case "IsGift":
      return book.IsGift ? "بله" : "خیر";
    case "GiftFrom":
      return book.GiftFrom ?? "";
    case "StorageLocation":
      return book.StorageLocation ?? "";
    case "PhysicalCondition":
      return book.PhysicalCondition
        ? catalogLabel(
            [...PHYSICAL_CONDITIONS, ...LEGACY_PHYSICAL_CONDITIONS],
            book.PhysicalCondition,
          )
        : "";
    case "PersonalNote":
      return book.PersonalNote ?? "";
    case "ReadingStatus":
      return catalogLabel(READING_STATUSES, book.ReadingStatus);
    case "ReadingStartedAt":
      return book.ReadingStartedAt ?? "";
    case "ReadingFinishedAt":
      return book.ReadingFinishedAt ?? "";
    case "ReadingProgressPercent":
      return String(book.ReadingProgressPercent ?? 0);
    case "ReadingNotes":
      return book.ReadingNotes ?? "";
    case "Quotes":
      return book.Quotes ?? "";
    case "Characters":
      return book.Characters ?? "";
    case "PlotSummary":
      return book.PlotSummary ?? "";
    case "ReaderTakeaways":
      return book.ReaderTakeaways ?? "";
    case "LastingImpression":
      return book.LastingImpression ?? "";
    case "PersonalEvaluation":
      return book.PersonalEvaluation ?? "";
    case "StudyIntro":
      return book.StudyIntro ?? "";
    case "CoreIdea":
      return book.CoreIdea ?? "";
    case "StudyCritique":
      return book.StudyCritique ?? "";
    case "StudyConclusion":
      return book.StudyConclusion ?? "";
    case "UserRating":
      return book.UserRating == null ? "" : String(book.UserRating);
    case "MasterpieceTier":
      return book.MasterpieceTier
        ? catalogLabel(HONOR_OPTIONS, book.MasterpieceTier)
        : "";
    default:
      return "";
  }
}

export async function buildOwnerBooksExcel(params: {
  ownerUserID: string;
  fields: BookExcelFieldKey[];
}): Promise<{ Buffer: Buffer; FileName: string; BookCount: number }> {
  const ownerBooks = await listOwnerBooks(params.ownerUserID);
  const types = await listBookTypes({ includeInactive: true });
  const typeByID = new Map(types.map((row) => [row.BookTypeID, row]));
  const categories = await listCategories();
  const categoryByID = new Map(
    categories.map((row) => [row.CategoryID, row.Title]),
  );

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Mokuroku";
  const sheet = workbook.addWorksheet("Books", {
    views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }],
  });
  sheet.columns = params.fields.map((key) => ({
    header: key,
    key,
    width: key === "Description" || key === "PersonalNote" ? 36 : 18,
  }));
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.alignment = { horizontal: "right", vertical: "middle" };

  for (const book of ownerBooks) {
    const type = book.BookTypeID ? typeByID.get(book.BookTypeID) : undefined;
    const extras = {
      SubCategoryTitle: book.SubCategoryID
        ? (categoryByID.get(book.SubCategoryID) ?? "")
        : "",
      WorkKindLabel:
        type?.BookTypeTitle ||
        book.WorkKind ||
        "",
    };
    const row = sheet.addRow(
      Object.fromEntries(
        params.fields.map((key) => [
          key,
          guardFormula(exportValue(book, key, extras).slice(0, MAX_CELL)),
        ]),
      ),
    );
    row.eachCell((cell) => {
      cell.numFmt = "@";
      cell.alignment = { horizontal: "right", vertical: "middle", wrapText: true };
    });
  }

  const stamp = new Date().toISOString().slice(0, 10);
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  return {
    Buffer: buffer,
    FileName: `mokuroku-books-${stamp}.xlsx`,
    BookCount: ownerBooks.length,
  };
}

type ParsedRow = {
  RowNumber: number;
  Values: Partial<Record<BookExcelFieldKey, string>>;
};

function parseWorkbookRows(workbook: ExcelJS.Workbook): ParsedRow[] {
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new Error("empty_sheet");
  if (sheet.columnCount > BOOK_EXCEL_MAX_COLS) throw new Error("too_many_columns");

  let headerRowNumber = 0;
  const headers: Array<BookExcelFieldKey | null> = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (headerRowNumber) return;
    const texts: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      if (col > BOOK_EXCEL_MAX_COLS) return;
      texts[col - 1] = cellText(cell.value);
    });
    if (texts.every((text) => !text)) return;
    headerRowNumber = rowNumber;
    for (let i = 0; i < texts.length; i += 1) {
      headers[i] = resolveBookExcelHeader(texts[i] ?? "");
    }
  });
  if (!headerRowNumber || headers.every((key) => !key)) {
    throw new Error("missing_headers");
  }

  const rows: ParsedRow[] = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber <= headerRowNumber) return;
    if (rows.length >= BOOK_EXCEL_MAX_ROWS) throw new Error("too_many_rows");
    const values: Partial<Record<BookExcelFieldKey, string>> = {};
    let any = false;
    headers.forEach((key, index) => {
      if (!key) return;
      const text = stripFormulaGuard(
        cellText(row.getCell(index + 1).value),
      ).slice(0, MAX_CELL);
      if (!text) return;
      values[key] = text;
      any = true;
    });
    if (any) rows.push({ RowNumber: rowNumber, Values: values });
  });
  return rows;
}

function matchBook(
  row: Partial<Record<BookExcelFieldKey, string>>,
  ownerBooks: OwnerBook[],
): { Book: OwnerBook | null; Ambiguous: boolean } {
  const bookID = (row.BookID ?? "").trim();
  if (bookID) {
    const found = ownerBooks.find((book) => book.BookID === bookID) ?? null;
    return { Book: found, Ambiguous: false };
  }

  const isbn = isbnDigits(row.ISBN ?? "");
  if (isbn.length >= 10) {
    const isbnMatches = ownerBooks.filter(
      (book) => isbnDigits(book.ISBN ?? "") === isbn,
    );
    const volume = latinDigits(row.VolumeNumber ?? "").trim();
    const narrowed = volume
      ? isbnMatches.filter(
          (book) => latinDigits(book.VolumeNumber ?? "").trim() === volume,
        )
      : isbnMatches;
    if (narrowed.length === 1) return { Book: narrowed[0]!, Ambiguous: false };
    if (narrowed.length > 1) {
      const title = normalizeNameKey(row.Title ?? "");
      const byTitle = title
        ? narrowed.filter(
            (book) => normalizeNameKey(book.TitleFa || book.Title) === title,
          )
        : narrowed;
      if (byTitle.length === 1) return { Book: byTitle[0]!, Ambiguous: false };
      if (byTitle.length > 1) return { Book: null, Ambiguous: true };
    }
  }

  const title = (row.Title ?? "").trim();
  if (!title) return { Book: null, Ambiguous: false };
  const key = identityKey({
    Title: title,
    Author: row.Author ?? "",
    VolumeNumber: row.VolumeNumber ?? "",
    Publisher: row.Publisher ?? "",
    PublishYear: row.PublishYear ?? "",
  });
  const matches = ownerBooks.filter(
    (book) =>
      identityKey({
        Title: book.TitleFa || book.Title,
        Author: book.Author ?? "",
        VolumeNumber: book.VolumeNumber ?? "",
        Publisher: book.Publisher ?? "",
        PublishYear: book.PublishYear ?? "",
      }) === key,
  );
  if (matches.length === 1) return { Book: matches[0]!, Ambiguous: false };
  if (matches.length > 1) return { Book: null, Ambiguous: true };

  // If the sheet omitted author/publisher, a unique title is still a stable match.
  if (!(row.Author ?? "").trim()) {
    const titleKey = normalizeNameKey(title);
    const volume = latinDigits(row.VolumeNumber ?? "").trim();
    const byTitle = ownerBooks.filter((book) => {
      if (normalizeNameKey(book.TitleFa || book.Title) !== titleKey) return false;
      if (!volume) return true;
      return latinDigits(book.VolumeNumber ?? "").trim() === volume;
    });
    if (byTitle.length === 1) return { Book: byTitle[0]!, Ambiguous: false };
    if (byTitle.length > 1) return { Book: null, Ambiguous: true };
  }
  return { Book: null, Ambiguous: false };
}

type FieldPatch = {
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
  genres?: string[];
  keywords?: string[];
  printRun?: string;
  editionNumber?: string;
  volumeNumber?: string;
  totalVolumes?: string;
  isSetPrice?: boolean;
  coverPriceAmount?: number | null;
  bookFormat?: string;
  bindingType?: string;
  isSlipcase?: boolean;
  trimSize?: string;
  pageCount?: number | null;
  chapterCount?: number | null;
  durationMinutes?: number | null;
  acquiredDate?: string;
  purchasePriceAmount?: number | null;
  bookstore?: string;
  isGift?: boolean;
  giftFrom?: string;
  storageLocation?: string;
  physicalCondition?: string;
  personalNote?: string;
  readingStatus?: "unread" | "reading" | "read" | "abandoned" | "paused";
  readingStartedAt?: string;
  readingFinishedAt?: string;
  readingProgressPercent?: number;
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
  userRating?: number | null;
  masterpieceTier?: string;
};

function applyFilledFields(
  values: Partial<Record<BookExcelFieldKey, string>>,
  lookups: {
    Types: Awaited<ReturnType<typeof listBookTypes>>;
    Categories: Awaited<ReturnType<typeof listCategories>>;
  },
): { Patch: FieldPatch; Errors: string[] } {
  const patch: FieldPatch = {};
  const errors: string[] = [];

  const text = (key: BookExcelFieldKey) => values[key]?.trim() ?? "";

  if (text("Title")) {
    patch.title = text("Title").slice(0, 300);
    patch.titleFa = patch.title;
  }
  if (text("TitleEn")) patch.titleEn = text("TitleEn").slice(0, 300);
  if (text("TitleOriginal")) {
    patch.titleOriginal = text("TitleOriginal").slice(0, 300);
  }
  if (text("Author")) patch.author = text("Author").slice(0, 300);
  if (text("Translator")) patch.translator = text("Translator").slice(0, 300);
  if (text("Publisher")) patch.publisher = text("Publisher").slice(0, 300);
  if (text("ISBN")) patch.isbn = latinDigits(text("ISBN")).slice(0, 40);
  if (text("PublishYear")) patch.publishYear = latinDigits(text("PublishYear")).slice(0, 20);
  if (text("EditionNote")) patch.editionNote = text("EditionNote").slice(0, 300);
  if (text("Description")) patch.description = text("Description").slice(0, 8000);
  if (text("PrintRun")) patch.printRun = text("PrintRun").slice(0, 40);
  if (text("EditionNumber")) patch.editionNumber = text("EditionNumber").slice(0, 40);
  if (text("VolumeNumber")) patch.volumeNumber = text("VolumeNumber").slice(0, 40);
  if (text("TotalVolumes")) patch.totalVolumes = text("TotalVolumes").slice(0, 40);
  if (text("Bookstore")) patch.bookstore = text("Bookstore").slice(0, 300);
  if (text("GiftFrom")) patch.giftFrom = text("GiftFrom").slice(0, 800);
  if (text("StorageLocation")) {
    patch.storageLocation = text("StorageLocation").slice(0, 300);
  }
  if (text("PersonalNote")) patch.personalNote = text("PersonalNote").slice(0, 8000);
  if (text("ReadingNotes")) patch.readingNotes = text("ReadingNotes").slice(0, 8000);
  if (text("Quotes")) patch.quotes = text("Quotes").slice(0, 8000);
  if (text("Characters")) patch.characters = text("Characters").slice(0, 8000);
  if (text("PlotSummary")) patch.plotSummary = text("PlotSummary").slice(0, 8000);
  if (text("ReaderTakeaways")) {
    patch.readerTakeaways = text("ReaderTakeaways").slice(0, 8000);
  }
  if (text("LastingImpression")) {
    patch.lastingImpression = text("LastingImpression").slice(0, 8000);
  }
  if (text("PersonalEvaluation")) {
    patch.personalEvaluation = text("PersonalEvaluation").slice(0, 8000);
  }
  if (text("StudyIntro")) patch.studyIntro = text("StudyIntro").slice(0, 8000);
  if (text("CoreIdea")) patch.coreIdea = text("CoreIdea").slice(0, 8000);
  if (text("StudyCritique")) patch.studyCritique = text("StudyCritique").slice(0, 8000);
  if (text("StudyConclusion")) {
    patch.studyConclusion = text("StudyConclusion").slice(0, 8000);
  }

  for (const key of ["Language", "OriginalLanguage", "SourceLanguage"] as const) {
    if (!text(key)) continue;
    const code = resolveLanguage(text(key));
    if (!code) {
      errors.push(key);
      continue;
    }
    if (key === "Language") patch.language = code;
    if (key === "OriginalLanguage") patch.originalLanguage = code;
    if (key === "SourceLanguage") patch.sourceLanguage = code;
  }

  if (text("IsTranslation")) {
    const parsed = parseBool(text("IsTranslation"));
    if (parsed == null) errors.push("IsTranslation");
    else patch.isTranslation = parsed;
  }
  if (text("IsSetPrice")) {
    const parsed = parseBool(text("IsSetPrice"));
    if (parsed == null) errors.push("IsSetPrice");
    else patch.isSetPrice = parsed;
  }
  if (text("IsGift")) {
    const parsed = parseBool(text("IsGift"));
    if (parsed == null) errors.push("IsGift");
    else patch.isGift = parsed;
  }

  if (text("WorkKind")) {
    const raw = text("WorkKind");
    const key = normalizeNameKey(raw);
    const found = lookups.Types.find(
      (type) =>
        normalizeNameKey(type.BookTypeTitle) === key ||
        normalizeNameKey(type.BookTypeCode) === key ||
        type.BookTypeID === raw,
    );
    if (!found) errors.push("WorkKind");
    else {
      patch.bookTypeID = found.BookTypeID;
      patch.workKind = found.BookTypeCode;
    }
  }

  if (text("PrimaryCategory")) {
    const key = normalizeNameKey(text("PrimaryCategory"));
    const main = lookups.Categories.find(
      (category) =>
        !category.ParentCategoryID && normalizeNameKey(category.Title) === key,
    );
    if (main) {
      patch.mainCategoryID = main.CategoryID;
      patch.primaryCategory = main.Title;
    } else {
      patch.primaryCategory = text("PrimaryCategory").slice(0, 80);
    }
  }

  if (text("SubCategoryTitle")) {
    const key = normalizeNameKey(text("SubCategoryTitle"));
    const sub = lookups.Categories.find(
      (category) =>
        !!category.ParentCategoryID &&
        normalizeNameKey(category.Title) === key &&
        (patch.mainCategoryID == null ||
          category.ParentCategoryID === patch.mainCategoryID),
    );
    if (!sub) errors.push("SubCategoryTitle");
    else {
      patch.subCategoryID = sub.CategoryID;
      if (!patch.mainCategoryID) patch.mainCategoryID = sub.ParentCategoryID;
    }
  }

  if (text("Genres")) patch.genres = splitList(text("Genres"));
  if (text("Keywords")) patch.keywords = splitList(text("Keywords"));

  if (text("BookFormat")) {
    const value = resolveCatalog(BOOK_FORMATS, text("BookFormat"));
    if (!value) errors.push("BookFormat");
    else patch.bookFormat = value;
  }
  if (text("BindingType")) {
    const value = resolveCatalog(BINDING_TYPES, text("BindingType"));
    if (!value) errors.push("BindingType");
    else patch.bindingType = value;
  }
  if (text("IsSlipcase")) {
    const parsed = parseBool(text("IsSlipcase"));
    if (parsed == null) errors.push("IsSlipcase");
    else patch.isSlipcase = parsed;
  }
  if (text("TrimSize")) {
    const value = resolveCatalog(TRIM_SIZES, text("TrimSize"));
    if (!value) errors.push("TrimSize");
    else patch.trimSize = value;
  }
  if (text("PhysicalCondition")) {
    const value = resolveCatalog(
      [...PHYSICAL_CONDITIONS, ...LEGACY_PHYSICAL_CONDITIONS],
      text("PhysicalCondition"),
    );
    if (!value) errors.push("PhysicalCondition");
    else patch.physicalCondition = value;
  }
  if (text("ReadingStatus")) {
    const value = resolveCatalog(READING_STATUSES, text("ReadingStatus"));
    if (!value) errors.push("ReadingStatus");
    else if (
      value === "unread" ||
      value === "reading" ||
      value === "read" ||
      value === "abandoned" ||
      value === "paused"
    ) {
      patch.readingStatus = value;
    } else errors.push("ReadingStatus");
  }
  if (text("MasterpieceTier")) {
    const value = resolveCatalog(HONOR_OPTIONS, text("MasterpieceTier"));
    if (!value) errors.push("MasterpieceTier");
    else patch.masterpieceTier = value;
  }

  if (text("CoverPriceAmount")) {
    const n = parseIntCell(text("CoverPriceAmount"), 0, 1_000_000_000_000);
    if (n === "invalid" || n == null) errors.push("CoverPriceAmount");
    else patch.coverPriceAmount = n;
  }
  if (text("PurchasePriceAmount")) {
    const n = parseIntCell(text("PurchasePriceAmount"), 0, 1_000_000_000_000);
    if (n === "invalid" || n == null) errors.push("PurchasePriceAmount");
    else patch.purchasePriceAmount = n;
  }
  if (text("PageCount")) {
    const n = parseIntCell(text("PageCount"), 0, 100_000);
    if (n === "invalid" || n == null) errors.push("PageCount");
    else patch.pageCount = n;
  }
  if (text("ChapterCount")) {
    const n = parseIntCell(text("ChapterCount"), 0, 10_000);
    if (n === "invalid" || n == null) errors.push("ChapterCount");
    else patch.chapterCount = n;
  }
  if (text("DurationMinutes")) {
    const n = parseIntCell(text("DurationMinutes"), 0, 100_000);
    if (n === "invalid" || n == null) errors.push("DurationMinutes");
    else patch.durationMinutes = n;
  }
  if (text("ReadingProgressPercent")) {
    const n = parseIntCell(text("ReadingProgressPercent"), 0, 100);
    if (n === "invalid" || n == null) errors.push("ReadingProgressPercent");
    else patch.readingProgressPercent = n;
  }
  if (text("UserRating")) {
    const n = parseRating(text("UserRating"));
    if (n === "invalid" || n == null) errors.push("UserRating");
    else patch.userRating = n;
  }

  for (const key of [
    "AcquiredDate",
    "ReadingStartedAt",
    "ReadingFinishedAt",
  ] as const) {
    if (!text(key)) continue;
    const date = parseDate(text(key));
    if (!date) {
      errors.push(key);
      continue;
    }
    if (key === "AcquiredDate") patch.acquiredDate = date;
    if (key === "ReadingStartedAt") patch.readingStartedAt = date;
    if (key === "ReadingFinishedAt") patch.readingFinishedAt = date;
  }

  return { Patch: patch, Errors: errors };
}

function patchHasChanges(patch: FieldPatch): boolean {
  return Object.keys(patch).length > 0;
}

export function isXlsxBuffer(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
  );
}

export async function importOwnerBooksExcel(params: {
  ownerUserID: string;
  buffer: Buffer;
}): Promise<BookExcelImportResult> {
  if (params.buffer.length === 0 || params.buffer.length > BOOK_EXCEL_MAX_BYTES) {
    throw new Error("file_too_large");
  }
  if (!isXlsxBuffer(params.buffer)) throw new Error("invalid_file");

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(params.buffer as unknown as ArrayBuffer);
  } catch {
    throw new Error("invalid_file");
  }

  const rows = parseWorkbookRows(workbook);
  const ownerBooks = await listOwnerBooks(params.ownerUserID);
  const defaultLibrary = await ensureDefaultLibrary(params.ownerUserID);
  const ownedLibraries = await listOwnerLibraries(params.ownerUserID);
  const types = await listBookTypes({ includeInactive: true });
  const categories = await listCategories();

  const result: BookExcelImportResult = {
    UpdatedCount: 0,
    CreatedCount: 0,
    UnchangedCount: 0,
    SkippedCount: 0,
    Messages: [],
  };

  const pushMessage = (text: string) => {
    if (result.Messages.length < 12) result.Messages.push(text);
  };

  for (const row of rows) {
    const matched = matchBook(row.Values, ownerBooks);
    if (matched.Ambiguous) {
      result.SkippedCount += 1;
      pushMessage(`ردیف ${row.RowNumber}: چند کتاب مشابه پیدا شد.`);
      continue;
    }

    const applied = applyFilledFields(row.Values, {
      Types: types,
      Categories: categories,
    });
    if (applied.Errors.length > 0) {
      result.SkippedCount += 1;
      pushMessage(
        `ردیف ${row.RowNumber}: مقدار نامعتبر در ${applied.Errors.join("، ")}.`,
      );
      continue;
    }

    if (matched.Book) {
      if (!patchHasChanges(applied.Patch)) {
        result.UnchangedCount += 1;
        continue;
      }
      try {
        await updateBookFields({
          bookID: matched.Book.BookID,
          actorUserID: params.ownerUserID,
          ...applied.Patch,
        });
        result.UpdatedCount += 1;
        const refreshed = await db
          .select()
          .from(books)
          .where(eq(books.BookID, matched.Book.BookID))
          .limit(1)
          .then((found) => found[0]);
        if (refreshed) {
          const index = ownerBooks.findIndex(
            (book) => book.BookID === refreshed.BookID,
          );
          if (index >= 0) {
            ownerBooks[index] = {
              ...refreshed,
              LibraryName: matched.Book.LibraryName,
            };
          }
        }
      } catch {
        result.SkippedCount += 1;
        pushMessage(`ردیف ${row.RowNumber}: به‌روزرسانی انجام نشد.`);
      }
      continue;
    }

    const title = (row.Values.Title ?? "").trim();
    if (!title) {
      result.SkippedCount += 1;
      pushMessage(`ردیف ${row.RowNumber}: برای کتاب تازه عنوان لازم است.`);
      continue;
    }

    const libraryName = (row.Values.LibraryName ?? "").trim();
    const library =
      (libraryName
        ? ownedLibraries.find(
            (item) => normalizeNameKey(item.Name) === normalizeNameKey(libraryName),
          )
        : null) ?? defaultLibrary;

    const author = (row.Values.Author ?? "").trim() || "نامشخص";
    const requestedID = (row.Values.BookID ?? "").trim();
    const reusableID = isBookCode(requestedID) ? requestedID : "";
    if (reusableID) {
      const taken = await db
        .select({ BookID: books.BookID })
        .from(books)
        .where(eq(books.BookID, reusableID))
        .limit(1)
        .then((found) => found[0]);
      if (taken) {
        result.SkippedCount += 1;
        pushMessage(`ردیف ${row.RowNumber}: این کد کتاب قابل استفاده نیست.`);
        continue;
      }
    }
    try {
      const created = await createBook({
        libraryID: library.LibraryID,
        actorUserID: params.ownerUserID,
        bookID: reusableID || undefined,
        title,
        titleFa: title,
        author,
        titleEn: applied.Patch.titleEn,
        titleOriginal: applied.Patch.titleOriginal,
        publisher: applied.Patch.publisher,
        translator: applied.Patch.translator,
        isbn: applied.Patch.isbn,
        publishYear: applied.Patch.publishYear,
        language: applied.Patch.language,
        originalLanguage: applied.Patch.originalLanguage,
        sourceLanguage: applied.Patch.sourceLanguage,
        isTranslation: applied.Patch.isTranslation,
        editionNote: applied.Patch.editionNote,
        description: applied.Patch.description,
        bookTypeID: applied.Patch.bookTypeID,
        workKind: applied.Patch.workKind,
        primaryCategory: applied.Patch.primaryCategory,
        mainCategoryID: applied.Patch.mainCategoryID,
        subCategoryID: applied.Patch.subCategoryID,
        genres: applied.Patch.genres,
        keywords: applied.Patch.keywords,
        printRun: applied.Patch.printRun,
        editionNumber: applied.Patch.editionNumber,
        volumeNumber: applied.Patch.volumeNumber,
        totalVolumes: applied.Patch.totalVolumes,
        isSetPrice: applied.Patch.isSetPrice,
        coverPriceAmount: applied.Patch.coverPriceAmount,
        bookFormat: applied.Patch.bookFormat,
        bindingType: applied.Patch.bindingType,
        isSlipcase: applied.Patch.isSlipcase,
        trimSize: applied.Patch.trimSize,
        pageCount: applied.Patch.pageCount,
        chapterCount: applied.Patch.chapterCount,
        durationMinutes: applied.Patch.durationMinutes,
        acquiredDate: applied.Patch.acquiredDate,
        purchasePriceAmount: applied.Patch.purchasePriceAmount,
        bookstore: applied.Patch.bookstore,
        isGift: applied.Patch.isGift,
        giftFrom: applied.Patch.giftFrom,
        storageLocation: applied.Patch.storageLocation,
        physicalCondition: applied.Patch.physicalCondition,
        personalNote: applied.Patch.personalNote,
        readingStartedAt: applied.Patch.readingStartedAt,
        readingFinishedAt: applied.Patch.readingFinishedAt,
        readingProgressPercent: applied.Patch.readingProgressPercent,
        readingNotes: applied.Patch.readingNotes,
        quotes: applied.Patch.quotes,
        characters: applied.Patch.characters,
        plotSummary: applied.Patch.plotSummary,
        readerTakeaways: applied.Patch.readerTakeaways,
        readingStatus: applied.Patch.readingStatus,
        userRating: applied.Patch.userRating,
        masterpieceTier: applied.Patch.masterpieceTier,
      });
      const studyPatch = {
        lastingImpression: applied.Patch.lastingImpression,
        personalEvaluation: applied.Patch.personalEvaluation,
        studyIntro: applied.Patch.studyIntro,
        coreIdea: applied.Patch.coreIdea,
        studyCritique: applied.Patch.studyCritique,
        studyConclusion: applied.Patch.studyConclusion,
      };
      if (Object.values(studyPatch).some((value) => value !== undefined)) {
        await updateBookFields({
          bookID: created.BookID,
          actorUserID: params.ownerUserID,
          ...studyPatch,
        });
      }
      result.CreatedCount += 1;
      ownerBooks.push({
        ...created,
        LibraryName: library.Name,
      });
    } catch {
      result.SkippedCount += 1;
      pushMessage(`ردیف ${row.RowNumber}: ساخت کتاب انجام نشد.`);
    }
  }

  return result;
}

export function bookExcelFieldCatalog() {
  return BOOK_EXCEL_FIELDS.map((field) => ({
    Key: field.Key,
    LabelFa: field.LabelFa,
  }));
}
