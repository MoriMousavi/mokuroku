/**
 * Central option catalogs for Mokuroku book forms.
 * Keep all selectable defaults here — UI/API should import from this module.
 */

export type CatalogOption = {
  value: string;
  labelFa: string;
  labelEn: string;
};

function opt(value: string, labelFa: string, labelEn: string): CatalogOption {
  return { value, labelFa, labelEn };
}

/**
 * Display fallbacks for Books.WorkKind / BookTypeCode.
 * Canonical editable rows live in BookTypes (seed + admin).
 */
export const BOOK_TYPES = [
  opt("novel_story", "رمان و داستان", "Novel & story"),
  opt("poetry_divan", "شعر و دیوان", "Poetry & divan"),
  opt("play", "نمایشنامه", "Play"),
  opt("screenplay", "فیلمنامه", "Screenplay"),
  opt("educational_science", "علمی و آموزشی", "Science & education"),
  opt("philosophy_thought", "فلسفی و فکری", "Philosophy & thought"),
  opt("history_social", "تاریخی و اجتماعی", "History & society"),
  opt("nonfiction_lit", "ادبیات غیرداستانی", "Nonfiction literature"),
  opt("reference_encyclopedia", "مرجع و دانشنامه", "Reference & encyclopedia"),
  opt("other", "سایر", "Other"),
  // Legacy codes kept for older rows / labels
  opt("general", "کتاب عمومی", "General book"),
  opt("novel", "رمان", "Novel"),
  opt("short_stories", "مجموعه داستان", "Short-story collection"),
  opt("collection", "مجموعه", "Collection"),
  opt("reference", "کتاب مرجع", "Reference"),
  opt("textbook", "کتاب درسی / آموزشی", "Textbook / educational"),
  opt("specialized", "کتاب تخصصی", "Specialized"),
  opt("fine", "کتاب نفیس", "Fine / deluxe"),
  opt("manuscript", "کتاب خطی", "Manuscript"),
  opt("poetry", "شعر", "Poetry"),
  opt("essay", "مقاله / اثر", "Essay"),
] as const;

export type BookType = (typeof BOOK_TYPES)[number]["value"];
export const BOOK_TYPE_VALUES = BOOK_TYPES.map((o) => o.value) as [
  BookType,
  ...BookType[],
];

/** Primary category / دسته‌بندی اصلی. */
export const PRIMARY_CATEGORIES = [
  opt("fiction", "داستانی", "Fiction"),
  opt("nonfiction", "غیرداستانی", "Non-fiction"),
  opt("literature", "ادبیات", "Literature"),
  opt("poetry", "شعر", "Poetry"),
  opt("history", "تاریخ", "History"),
  opt("philosophy", "فلسفه", "Philosophy"),
  opt("religion", "دین و عرفان", "Religion & mysticism"),
  opt("science", "علوم", "Science"),
  opt("technology", "فناوری", "Technology"),
  opt("art", "هنر", "Art"),
  opt("children", "کودک و نوجوان", "Children & YA"),
  opt("education", "آموزش", "Education"),
  opt("biography", "زندگی‌نامه", "Biography"),
  opt("other", "سایر", "Other"),
] as const;

export type PrimaryCategory = (typeof PRIMARY_CATEGORIES)[number]["value"];
export const PRIMARY_CATEGORY_VALUES = PRIMARY_CATEGORIES.map((o) => o.value) as [
  PrimaryCategory,
  ...PrimaryCategory[],
];

/** Genre chips (multi-select). */
export const GENRES = [
  opt("literary", "ادبی", "Literary"),
  opt("classic", "کلاسیک", "Classic"),
  opt("contemporary", "معاصر", "Contemporary"),
  opt("mystery", "معمایی", "Mystery"),
  opt("thriller", "مهیج", "Thriller"),
  opt("romance", "عاشقانه", "Romance"),
  opt("fantasy", "فانتزی", "Fantasy"),
  opt("scifi", "علمی‌تخیلی", "Science fiction"),
  opt("horror", "وحشت", "Horror"),
  opt("historical", "تاریخی", "Historical"),
  opt("humor", "طنز", "Humor"),
  opt("drama", "درام", "Drama"),
  opt("adventure", "ماجراجویی", "Adventure"),
  opt("self_help", "خودسازی", "Self-help"),
  opt("business", "کسب‌وکار", "Business"),
  opt("other", "سایر", "Other"),
] as const;

export type Genre = (typeof GENRES)[number]["value"];
export const GENRE_VALUES = GENRES.map((o) => o.value) as [Genre, ...Genre[]];

/** Format / قالب. */
export const BOOK_FORMATS = [
  opt("print", "چاپی", "Print"),
  opt("ebook", "الکترونیکی", "E-book"),
  opt("audiobook", "صوتی", "Audiobook"),
] as const;

export type BookFormat = (typeof BOOK_FORMATS)[number]["value"];
export const BOOK_FORMAT_VALUES = BOOK_FORMATS.map((o) => o.value) as [
  BookFormat,
  ...BookFormat[],
];

/** Binding / نوع جلد. */
export const BINDING_TYPES = [
  opt("paperback", "نرم", "Paperback"),
  opt("hardcover", "سخت", "Hardcover"),
] as const;

export type BindingType = (typeof BINDING_TYPES)[number]["value"];
export const BINDING_TYPE_VALUES = BINDING_TYPES.map((o) => o.value) as [
  BindingType,
  ...BindingType[],
];

/** Trim size / قطع. */
export const TRIM_SIZES = [
  opt("vaziri", "وزیری", "Vaziri"),
  opt("roghei", "رقعی", "Roghei"),
  opt("paltoi", "پالتویی", "Paltoi"),
  opt("kheshti", "خشتی", "Kheshti"),
  opt("soltani", "سلطانی", "Soltani"),
  opt("rahli", "رحلی", "Rahli"),
  opt("jibi", "جیبی", "Pocket"),
  opt("a4", "A4", "A4"),
  opt("a5", "A5", "A5"),
  opt("other", "سایر", "Other"),
] as const;

export type TrimSize = (typeof TRIM_SIZES)[number]["value"];
export const TRIM_SIZE_VALUES = TRIM_SIZES.map((o) => o.value) as [
  TrimSize,
  ...TrimSize[],
];

/** Physical condition. */
export const PHYSICAL_CONDITIONS = [
  opt("intact", "سالم", "Intact"),
  opt("used", "مستعمل", "Used"),
  opt("damaged", "آسیب‌دیده", "Damaged"),
] as const;

export const DEFAULT_PHYSICAL_CONDITION = "intact";

/** Older values still stored on some books; shown, but no longer offered. */
export const LEGACY_PHYSICAL_CONDITIONS = [
  opt("new", "نو", "New"),
  opt("very_good", "بسیار خوب", "Very good"),
  opt("good", "خوب", "Good"),
] as const;

export type PhysicalCondition =
  | (typeof PHYSICAL_CONDITIONS)[number]["value"]
  | (typeof LEGACY_PHYSICAL_CONDITIONS)[number]["value"];
export const PHYSICAL_CONDITION_VALUES = [
  ...PHYSICAL_CONDITIONS,
  ...LEGACY_PHYSICAL_CONDITIONS,
].map((o) => o.value) as [PhysicalCondition, ...PhysicalCondition[]];

/** Formats that have no paper size (trim) and, for audio, a duration. */
export function isDigitalFormat(format: string): boolean {
  return format === "ebook" || format === "audiobook";
}

/** Reading status (includes abandoned/half-finished). */
export const READING_STATUSES = [
  opt("unread", "شروع نشده", "Not started"),
  opt("reading", "در حال مطالعه", "Reading"),
  opt("read", "خوانده‌شده", "Read"),
  opt("abandoned", "نیمه‌تمام", "Abandoned / unfinished"),
  opt("paused", "متوقف", "Paused"),
] as const;

export type ReadingStatus = (typeof READING_STATUSES)[number]["value"];
export const READING_STATUS_VALUES = READING_STATUSES.map((o) => o.value) as [
  ReadingStatus,
  ...ReadingStatus[],
];

export const DEFAULT_CURRENCY = "IRR";

export function catalogLabel(
  options: readonly CatalogOption[],
  value: string | null | undefined,
  locale: "fa" | "en" = "fa",
): string {
  const found = options.find((o) => o.value === value);
  if (!found) return value ?? "";
  return locale === "en" ? found.labelEn : found.labelFa;
}

export function isCatalogValue(
  options: readonly CatalogOption[],
  value: string | null | undefined,
): boolean {
  if (!value) return false;
  return options.some((o) => o.value === value);
}

/** Parse JSON string array safely. */
export function parseStringList(raw: string | null | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((x) => String(x).trim())
      .filter(Boolean)
      .slice(0, 40);
  } catch {
    return raw
      .split(/[,،]/)
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 40);
  }
}

export function serializeStringList(items: string[]): string {
  const clean = items.map((x) => x.trim()).filter(Boolean).slice(0, 40);
  return JSON.stringify(clean);
}
