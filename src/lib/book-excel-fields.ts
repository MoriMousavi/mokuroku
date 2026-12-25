/** Client-safe Excel field catalog. Column headers stay PascalCase. */

export const BOOK_EXCEL_FIELDS = [
  { Key: "BookID", LabelFa: "شناسه کتاب" },
  { Key: "LibraryName", LabelFa: "نام کتابخانه" },
  { Key: "Title", LabelFa: "عنوان" },
  { Key: "TitleEn", LabelFa: "عنوان انگلیسی" },
  { Key: "TitleOriginal", LabelFa: "عنوان اصلی" },
  { Key: "Author", LabelFa: "نویسنده" },
  { Key: "Translator", LabelFa: "مترجم" },
  { Key: "Publisher", LabelFa: "ناشر" },
  { Key: "ISBN", LabelFa: "شابک" },
  { Key: "PublishYear", LabelFa: "سال نشر" },
  { Key: "Language", LabelFa: "زبان" },
  { Key: "OriginalLanguage", LabelFa: "زبان اصلی" },
  { Key: "SourceLanguage", LabelFa: "زبان مبدأ" },
  { Key: "IsTranslation", LabelFa: "ترجمه" },
  { Key: "EditionNote", LabelFa: "یادداشت ویرایش" },
  { Key: "Description", LabelFa: "معرفی" },
  { Key: "WorkKind", LabelFa: "نوع اثر" },
  { Key: "PrimaryCategory", LabelFa: "دسته‌بندی اصلی" },
  { Key: "SubCategoryTitle", LabelFa: "دسته‌بندی فرعی" },
  { Key: "Genres", LabelFa: "ژانر" },
  { Key: "Keywords", LabelFa: "کلیدواژه" },
  { Key: "PrintRun", LabelFa: "نوبت چاپ" },
  { Key: "EditionNumber", LabelFa: "شماره ویرایش" },
  { Key: "VolumeNumber", LabelFa: "شماره جلد" },
  { Key: "TotalVolumes", LabelFa: "تعداد جلد" },
  { Key: "IsSetPrice", LabelFa: "قیمت مجموعه" },
  { Key: "CoverPriceAmount", LabelFa: "قیمت پشت جلد" },
  { Key: "BookFormat", LabelFa: "قالب" },
  { Key: "BindingType", LabelFa: "نوع صحافی" },
  { Key: "IsSlipcase", LabelFa: "قابدار" },
  { Key: "TrimSize", LabelFa: "قطع" },
  { Key: "PageCount", LabelFa: "تعداد صفحه" },
  { Key: "ChapterCount", LabelFa: "تعداد فصل" },
  { Key: "DurationMinutes", LabelFa: "مدت (دقیقه)" },
  { Key: "AcquiredDate", LabelFa: "تاریخ تهیه" },
  { Key: "PurchasePriceAmount", LabelFa: "قیمت خرید" },
  { Key: "Bookstore", LabelFa: "کتابفروشی" },
  { Key: "IsGift", LabelFa: "هدیه" },
  { Key: "GiftFrom", LabelFa: "هدیه از" },
  { Key: "StorageLocation", LabelFa: "محل نگهداری" },
  { Key: "PhysicalCondition", LabelFa: "وضعیت فیزیکی" },
  { Key: "PersonalNote", LabelFa: "یادداشت شخصی" },
  { Key: "ReadingStatus", LabelFa: "وضعیت مطالعه" },
  { Key: "ReadingStartedAt", LabelFa: "شروع خوانش" },
  { Key: "ReadingFinishedAt", LabelFa: "پایان خوانش" },
  { Key: "ReadingProgressPercent", LabelFa: "درصد پیشرفت" },
  { Key: "ReadingNotes", LabelFa: "یادداشت خوانش" },
  { Key: "Quotes", LabelFa: "نقل‌قول" },
  { Key: "Characters", LabelFa: "شخصیت‌ها" },
  { Key: "PlotSummary", LabelFa: "خلاصه" },
  { Key: "ReaderTakeaways", LabelFa: "برداشت‌ها" },
  { Key: "LastingImpression", LabelFa: "اثر ماندگار" },
  { Key: "PersonalEvaluation", LabelFa: "ارزیابی شخصی" },
  { Key: "StudyIntro", LabelFa: "مقدمه مطالعه" },
  { Key: "CoreIdea", LabelFa: "ایده اصلی" },
  { Key: "StudyCritique", LabelFa: "نقد" },
  { Key: "StudyConclusion", LabelFa: "جمع‌بندی" },
  { Key: "UserRating", LabelFa: "امتیاز" },
  { Key: "MasterpieceTier", LabelFa: "شاهکار" },
] as const;

export type BookExcelFieldKey = (typeof BOOK_EXCEL_FIELDS)[number]["Key"];

export const BOOK_EXCEL_FIELD_KEYS = BOOK_EXCEL_FIELDS.map(
  (field) => field.Key,
) as BookExcelFieldKey[];

const KEY_SET = new Set<string>(BOOK_EXCEL_FIELD_KEYS);

const LABEL_TO_KEY = new Map<string, BookExcelFieldKey>(
  BOOK_EXCEL_FIELDS.map((field) => [field.LabelFa, field.Key]),
);

export function isBookExcelFieldKey(value: string): value is BookExcelFieldKey {
  return KEY_SET.has(value);
}

const HEADER_ALIASES = new Map<string, BookExcelFieldKey>([
  ["کد کتاب", "BookID"],
  ["کدکتاب", "BookID"],
  ["BookCode", "BookID"],
  ["عنوان کتاب", "Title"],
  ["عنوان انگلیسی", "TitleEn"],
]);

/** Accept PascalCase headers, Persian picker labels, and common book-code names. */
export function resolveBookExcelHeader(
  raw: string,
): BookExcelFieldKey | null {
  const header = raw.replace(/^\uFEFF/, "").trim();
  if (!header) return null;
  if (isBookExcelFieldKey(header)) return header;
  return LABEL_TO_KEY.get(header) ?? HEADER_ALIASES.get(header) ?? null;
}

export function parseBookExcelFieldList(
  raw: string | null | undefined,
): BookExcelFieldKey[] | null {
  if (raw == null || !raw.trim()) return [...BOOK_EXCEL_FIELD_KEYS];
  const parts = raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const unique: BookExcelFieldKey[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    if (!isBookExcelFieldKey(part) || seen.has(part)) {
      if (!isBookExcelFieldKey(part)) return null;
      continue;
    }
    seen.add(part);
    unique.push(part);
  }
  return unique.length > 0 ? unique : null;
}
