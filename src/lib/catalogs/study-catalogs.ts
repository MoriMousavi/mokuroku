/** Labels for the study dossier. Value lists mirror the server lists in `lib/book-study.ts`. */

export type StudyOption = { value: string; labelFa: string; labelEn: string };

export const STRUCTURE_KINDS: readonly StudyOption[] = [
  { value: "book", labelFa: "کل کتاب", labelEn: "Whole book" },
  { value: "part", labelFa: "بخش", labelEn: "Part" },
  { value: "chapter", labelFa: "فصل", labelEn: "Chapter" },
  { value: "topic", labelFa: "موضوع", labelEn: "Topic" },
  { value: "idea", labelFa: "ایده", labelEn: "Idea" },
  { value: "supplement", labelFa: "یادداشت تکمیلی", labelEn: "Supplement" },
  { value: "story", labelFa: "داستان", labelEn: "Story" },
  { value: "act", labelFa: "پرده", labelEn: "Act" },
  { value: "path", labelFa: "مسیر", labelEn: "Path" },
  { value: "other", labelFa: "سایر", labelEn: "Other" },
];

export const ELEMENT_KINDS: readonly StudyOption[] = [
  { value: "character", labelFa: "شخصیت داستانی", labelEn: "Character" },
  { value: "person", labelFa: "شخص واقعی/تاریخی", labelEn: "Real person" },
  { value: "place", labelFa: "مکان", labelEn: "Place" },
  { value: "event", labelFa: "رویداد", labelEn: "Event" },
  { value: "concept", labelFa: "مفهوم", labelEn: "Concept" },
  { value: "theory", labelFa: "نظریه", labelEn: "Theory" },
  { value: "organization", labelFa: "سازمان", labelEn: "Organization" },
  { value: "work", labelFa: "اثر/سند", labelEn: "Work / document" },
];

export type PointFamily = "notes" | "quotes";
export type PointOption = StudyOption & { family: PointFamily };

/** One list for the user; quote-like kinds live in BookQuotes, the rest in BookNotes. */
export const POINT_KINDS: readonly PointOption[] = [
  { value: "quote", labelFa: "نقل‌قول", labelEn: "Quote", family: "quotes" },
  { value: "aphorism", labelFa: "جملهٔ قصار", labelEn: "Aphorism", family: "quotes" },
  { value: "proverb", labelFa: "ضرب‌المثل", labelEn: "Proverb", family: "quotes" },
  { value: "poem", labelFa: "شعر", labelEn: "Poem", family: "quotes" },
  { value: "idea", labelFa: "ایده", labelEn: "Idea", family: "notes" },
  { value: "tip", labelFa: "نکته", labelEn: "Tip", family: "notes" },
  { value: "fact", labelFa: "واقعیت", labelEn: "Fact", family: "notes" },
  { value: "question", labelFa: "پرسش", labelEn: "Question", family: "notes" },
  { value: "impression", labelFa: "برداشت شخصی", labelEn: "Impression", family: "notes" },
  { value: "critique", labelFa: "نقد", labelEn: "Critique", family: "notes" },
  { value: "argument", labelFa: "استدلال", labelEn: "Argument", family: "notes" },
  { value: "info", labelFa: "اطلاعات", labelEn: "Info", family: "notes" },
  { value: "other", labelFa: "سایر", labelEn: "Other", family: "notes" },
];

export function studyLabel(list: readonly StudyOption[], value: string): string {
  if (!value) return "";
  return list.find((o) => o.value === value)?.labelFa ?? value;
}

export function pointFamily(value: string): PointFamily {
  return POINT_KINDS.find((o) => o.value === value)?.family ?? "notes";
}

export function faDigits(value: string): string {
  return value.replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]!);
}

export function pageRangeText(from: string, to: string): string {
  const a = faDigits(from.trim());
  const b = faDigits(to.trim());
  if (a && b && a !== b) return `ص ${a}–${b}`;
  if (a || b) return `ص ${a || b}`;
  return "";
}
