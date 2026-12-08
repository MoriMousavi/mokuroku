/**
 * Canonical Book Type seed (نوع اثر) — form/nature only.
 * Title + Description are independent fields; «سایر» is always last in pickers.
 */

export type BookTypeSeed = {
  BookTypeID: string;
  BookTypeCode: string;
  BookTypeTitle: string;
  BookTypeDescription: string;
  IsOther: boolean;
  SortOrder: number;
};

export const BOOK_TYPE_SEEDS: readonly BookTypeSeed[] = [
  {
    BookTypeID: "bt_novel_story",
    BookTypeCode: "novel_story",
    BookTypeTitle: "رمان و داستان",
    BookTypeDescription: "شامل رمان، داستان کوتاه و مجموعه داستان",
    IsOther: false,
    SortOrder: 10,
  },
  {
    BookTypeID: "bt_poetry_divan",
    BookTypeCode: "poetry_divan",
    BookTypeTitle: "شعر و دیوان",
    BookTypeDescription: "شامل دیوان اشعار، مجموعه شعر و منظومه",
    IsOther: false,
    SortOrder: 20,
  },
  {
    BookTypeID: "bt_play",
    BookTypeCode: "play",
    BookTypeTitle: "نمایشنامه",
    BookTypeDescription: "شامل متون نمایشی و آثار نوشته‌شده برای اجرا در تئاتر",
    IsOther: false,
    SortOrder: 30,
  },
  {
    BookTypeID: "bt_screenplay",
    BookTypeCode: "screenplay",
    BookTypeTitle: "فیلمنامه",
    BookTypeDescription: "شامل متون نوشته‌شده برای تولید فیلم و آثار تصویری",
    IsOther: false,
    SortOrder: 40,
  },
  {
    BookTypeID: "bt_educational_science",
    BookTypeCode: "educational_science",
    BookTypeTitle: "علمی و آموزشی",
    BookTypeDescription: "شامل علوم پایه، مهندسی، پزشکی، آموزش و متون تخصصی",
    IsOther: false,
    SortOrder: 50,
  },
  {
    BookTypeID: "bt_philosophy_thought",
    BookTypeCode: "philosophy_thought",
    BookTypeTitle: "فلسفی و فکری",
    BookTypeDescription: "شامل فلسفه، منطق، مکاتب فکری و اندیشه",
    IsOther: false,
    SortOrder: 60,
  },
  {
    BookTypeID: "bt_history_social",
    BookTypeCode: "history_social",
    BookTypeTitle: "تاریخی و اجتماعی",
    BookTypeDescription: "شامل تاریخ، جامعه‌شناسی، سیاست و مطالعات اجتماعی",
    IsOther: false,
    SortOrder: 70,
  },
  {
    BookTypeID: "bt_nonfiction_lit",
    BookTypeCode: "nonfiction_lit",
    BookTypeTitle: "ادبیات غیرداستانی",
    BookTypeDescription:
      "شامل جستار، خاطرات، سفرنامه، زندگی‌نامه و روایت‌های مستند",
    IsOther: false,
    SortOrder: 80,
  },
  {
    BookTypeID: "bt_reference_encyclopedia",
    BookTypeCode: "reference_encyclopedia",
    BookTypeTitle: "مرجع و دانشنامه",
    BookTypeDescription:
      "شامل فرهنگ لغت، دایرةالمعارف، اطلس و سایر منابع مرجع",
    IsOther: false,
    SortOrder: 90,
  },
  {
    BookTypeID: "bt_other",
    BookTypeCode: "other",
    BookTypeTitle: "سایر",
    BookTypeDescription: "آثاری که در انواع بالا جای نمی‌گیرند",
    IsOther: true,
    SortOrder: 1000,
  },
] as const;

/**
 * Map older Books.WorkKind values onto seed BookTypeCode without inventing
 * extra category rows. Unmapped kinds stay on WorkKind until the user picks.
 */
export const LEGACY_WORK_KIND_TO_CODE: Readonly<Record<string, string>> = {
  novel: "novel_story",
  short_stories: "novel_story",
  collection: "novel_story",
  poetry: "poetry_divan",
  poetry_divan: "poetry_divan",
  play: "play",
  screenplay: "screenplay",
  textbook: "educational_science",
  specialized: "educational_science",
  essay: "nonfiction_lit",
  reference: "reference_encyclopedia",
  general: "other",
  fine: "other",
  manuscript: "other",
  other: "other",
  novel_story: "novel_story",
  educational_science: "educational_science",
  philosophy_thought: "philosophy_thought",
  history_social: "history_social",
  nonfiction_lit: "nonfiction_lit",
  reference_encyclopedia: "reference_encyclopedia",
};
