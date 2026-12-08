/**
 * Built-in two-level subject taxonomy seed (دسته‌بندی موضوعی).
 * Titles are exact product copy; IDs are stable for idempotent seeding.
 */

export type SubjectSeedNode = {
  CategoryID: string;
  Title: string;
  Description?: string;
  children: Array<{ CategoryID: string; Title: string; Description?: string }>;
};

export const SUBJECT_CATEGORY_SEED: SubjectSeedNode[] = [
  {
    CategoryID: "cat-literature",
    Title: "ادبیات",
    children: [
      { CategoryID: "cat-literature-novel", Title: "رمان" },
      { CategoryID: "cat-literature-short-story", Title: "داستان کوتاه" },
      { CategoryID: "cat-literature-poetry", Title: "شعر" },
      { CategoryID: "cat-literature-divan", Title: "دیوان" },
      { CategoryID: "cat-literature-masnavi", Title: "منظومه" },
      { CategoryID: "cat-literature-play", Title: "نمایشنامه" },
      { CategoryID: "cat-literature-screenplay", Title: "فیلمنامه" },
    ],
  },
  {
    CategoryID: "cat-philosophy",
    Title: "فلسفه و اندیشه",
    children: [
      { CategoryID: "cat-philosophy-philosophy", Title: "فلسفه" },
      { CategoryID: "cat-philosophy-logic", Title: "منطق" },
      { CategoryID: "cat-philosophy-schools", Title: "مکاتب فکری" },
      { CategoryID: "cat-philosophy-ethics", Title: "اخلاق" },
      { CategoryID: "cat-philosophy-religion", Title: "دین و عرفان" },
    ],
  },
  {
    CategoryID: "cat-history",
    Title: "تاریخ و تمدن",
    children: [
      { CategoryID: "cat-history-iran", Title: "تاریخ ایران" },
      { CategoryID: "cat-history-world", Title: "تاریخ جهان" },
      { CategoryID: "cat-history-contemporary", Title: "تاریخ معاصر" },
      { CategoryID: "cat-history-archaeology", Title: "باستان‌شناسی" },
      { CategoryID: "cat-history-mythology", Title: "اسطوره‌شناسی" },
    ],
  },
  {
    CategoryID: "cat-social",
    Title: "علوم اجتماعی",
    children: [
      { CategoryID: "cat-social-sociology", Title: "جامعه‌شناسی" },
      { CategoryID: "cat-social-psychology", Title: "روان‌شناسی" },
      { CategoryID: "cat-social-politics", Title: "سیاست" },
      { CategoryID: "cat-social-economics", Title: "اقتصاد" },
      { CategoryID: "cat-social-anthropology", Title: "مردم‌شناسی" },
    ],
  },
  {
    CategoryID: "cat-science",
    Title: "علوم و فناوری",
    children: [
      { CategoryID: "cat-science-math", Title: "ریاضیات" },
      { CategoryID: "cat-science-physics", Title: "فیزیک" },
      { CategoryID: "cat-science-chemistry", Title: "شیمی" },
      { CategoryID: "cat-science-biology", Title: "زیست‌شناسی" },
      { CategoryID: "cat-science-medicine", Title: "پزشکی" },
      { CategoryID: "cat-science-engineering", Title: "مهندسی" },
      { CategoryID: "cat-science-tech", Title: "فناوری" },
    ],
  },
  {
    CategoryID: "cat-arts",
    Title: "هنر و فرهنگ",
    children: [
      { CategoryID: "cat-arts-cinema", Title: "سینما" },
      { CategoryID: "cat-arts-theatre", Title: "تئاتر" },
      { CategoryID: "cat-arts-music", Title: "موسیقی" },
      { CategoryID: "cat-arts-painting", Title: "نقاشی" },
      { CategoryID: "cat-arts-architecture", Title: "معماری" },
      { CategoryID: "cat-arts-photo", Title: "عکاسی" },
    ],
  },
  {
    CategoryID: "cat-education",
    Title: "آموزش و مهارت",
    children: [
      { CategoryID: "cat-education-language", Title: "آموزش زبان" },
      { CategoryID: "cat-education-management", Title: "مدیریت" },
      { CategoryID: "cat-education-business", Title: "کسب‌وکار" },
      { CategoryID: "cat-education-soft-skills", Title: "مهارت‌های فردی" },
      { CategoryID: "cat-education-specialized", Title: "آموزش تخصصی" },
    ],
  },
  {
    CategoryID: "cat-life",
    Title: "زندگی و تجربه",
    children: [
      { CategoryID: "cat-life-biography", Title: "زندگی‌نامه" },
      { CategoryID: "cat-life-memoir", Title: "خاطرات" },
      { CategoryID: "cat-life-travel", Title: "سفرنامه" },
      { CategoryID: "cat-life-essay", Title: "جستار" },
      { CategoryID: "cat-life-autobiography", Title: "خودزندگی‌نامه" },
    ],
  },
  {
    CategoryID: "cat-reference",
    Title: "منابع مرجع",
    children: [
      { CategoryID: "cat-reference-dictionary", Title: "فرهنگ لغت" },
      { CategoryID: "cat-reference-encyclopedia", Title: "دانشنامه" },
      { CategoryID: "cat-reference-atlas", Title: "اطلس" },
      { CategoryID: "cat-reference-guide", Title: "راهنما" },
      { CategoryID: "cat-reference-bibliography", Title: "کتاب‌شناسی" },
    ],
  },
];
