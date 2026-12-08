/** Common cities for residence pickers (creatable elsewhere). */
export const IRAN_CITIES: readonly string[] = [
  "تهران",
  "مشهد",
  "اصفهان",
  "شیراز",
  "تبریز",
  "کرج",
  "اهواز",
  "قم",
  "کرمانشاه",
  "ارومیه",
  "رشت",
  "زاهدان",
  "همدان",
  "کرمان",
  "یزد",
  "اردبیل",
  "بندرعباس",
  "اراک",
  "اسلام‌شهر",
  "زنجان",
  "سنندج",
  "قزوین",
  "خرم‌آباد",
  "گرگان",
  "ساری",
  "بوشهر",
  "بیرجند",
  "بجنورد",
  "ایلام",
  "شهرکرد",
  "یاسوج",
  "سمنان",
  "نیشابور",
  "کاشان",
  "نجف‌آباد",
  "ملایر",
  "مراغه",
  "بابل",
  "آمل",
  "قائم‌شهر",
] as const;

export function citiesForCountry(
  countryCode: string | null | undefined,
  usage?: Record<string, number>,
): string[] {
  const base =
    (countryCode ?? "").toUpperCase() === "IR" ? [...IRAN_CITIES] : [];
  if (!usage) return base;
  return base.sort(
    (a, b) =>
      (usage[b] ?? 0) - (usage[a] ?? 0) || a.localeCompare(b, "fa"),
  );
}
