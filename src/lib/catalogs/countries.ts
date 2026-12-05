export type CountryOption = {
  code: string;
  labelFa: string;
  labelEn: string;
};

function c(code: string, labelFa: string, labelEn: string): CountryOption {
  return { code, labelFa, labelEn };
}

/** ISO 3166-1 alpha-2 countries used by person nationality select. */
export const COUNTRIES: readonly CountryOption[] = [
  c("IR", "ایران", "Iran"),
  c("AF", "افغانستان", "Afghanistan"),
  c("AL", "آلبانی", "Albania"),
  c("DZ", "الجزایر", "Algeria"),
  c("AR", "آرژانتین", "Argentina"),
  c("AM", "ارمنستان", "Armenia"),
  c("AU", "استرالیا", "Australia"),
  c("AT", "اتریش", "Austria"),
  c("AZ", "جمهوری آذربایجان", "Azerbaijan"),
  c("BH", "بحرین", "Bahrain"),
  c("BD", "بنگلادش", "Bangladesh"),
  c("BY", "بلاروس", "Belarus"),
  c("BE", "بلژیک", "Belgium"),
  c("BA", "بوسنی و هرزگوین", "Bosnia and Herzegovina"),
  c("BR", "برزیل", "Brazil"),
  c("BG", "بلغارستان", "Bulgaria"),
  c("CA", "کانادا", "Canada"),
  c("CL", "شیلی", "Chile"),
  c("CN", "چین", "China"),
  c("CO", "کلمبیا", "Colombia"),
  c("HR", "کرواسی", "Croatia"),
  c("CU", "کوبا", "Cuba"),
  c("CY", "قبرس", "Cyprus"),
  c("CZ", "چک", "Czechia"),
  c("DK", "دانمارک", "Denmark"),
  c("EG", "مصر", "Egypt"),
  c("EE", "استونی", "Estonia"),
  c("ET", "اتیوپی", "Ethiopia"),
  c("FI", "فنلاند", "Finland"),
  c("FR", "فرانسه", "France"),
  c("GE", "گرجستان", "Georgia"),
  c("DE", "آلمان", "Germany"),
  c("GR", "یونان", "Greece"),
  c("HU", "مجارستان", "Hungary"),
  c("IS", "ایسلند", "Iceland"),
  c("IN", "هند", "India"),
  c("ID", "اندونزی", "Indonesia"),
  c("IQ", "عراق", "Iraq"),
  c("IE", "ایرلند", "Ireland"),
  c("IL", "اسرائیل", "Israel"),
  c("IT", "ایتالیا", "Italy"),
  c("JP", "ژاپن", "Japan"),
  c("JO", "اردن", "Jordan"),
  c("KZ", "قزاقستان", "Kazakhstan"),
  c("KE", "کنیا", "Kenya"),
  c("KW", "کویت", "Kuwait"),
  c("KG", "قرقیزستان", "Kyrgyzstan"),
  c("LB", "لبنان", "Lebanon"),
  c("LY", "لیبی", "Libya"),
  c("LT", "لیتوانی", "Lithuania"),
  c("LU", "لوکزامبورگ", "Luxembourg"),
  c("MY", "مالزی", "Malaysia"),
  c("MX", "مکزیک", "Mexico"),
  c("MD", "مولداوی", "Moldova"),
  c("MN", "مغولستان", "Mongolia"),
  c("MA", "مراکش", "Morocco"),
  c("NL", "هلند", "Netherlands"),
  c("NZ", "نیوزیلند", "New Zealand"),
  c("NG", "نیجریه", "Nigeria"),
  c("NO", "نروژ", "Norway"),
  c("OM", "عمان", "Oman"),
  c("PK", "پاکستان", "Pakistan"),
  c("PS", "فلسطین", "Palestine"),
  c("PA", "پاناما", "Panama"),
  c("PE", "پرو", "Peru"),
  c("PH", "فیلیپین", "Philippines"),
  c("PL", "لهستان", "Poland"),
  c("PT", "پرتغال", "Portugal"),
  c("QA", "قطر", "Qatar"),
  c("RO", "رومانی", "Romania"),
  c("RU", "روسیه", "Russia"),
  c("SA", "عربستان سعودی", "Saudi Arabia"),
  c("RS", "صربستان", "Serbia"),
  c("SG", "سنگاپور", "Singapore"),
  c("SK", "اسلواکی", "Slovakia"),
  c("SI", "اسلوونی", "Slovenia"),
  c("ZA", "آفریقای جنوبی", "South Africa"),
  c("KR", "کره جنوبی", "South Korea"),
  c("ES", "اسپانیا", "Spain"),
  c("LK", "سری‌لانکا", "Sri Lanka"),
  c("SE", "سوئد", "Sweden"),
  c("CH", "سوئیس", "Switzerland"),
  c("SY", "سوریه", "Syria"),
  c("TJ", "تاجیکستان", "Tajikistan"),
  c("TZ", "تانزانیا", "Tanzania"),
  c("TH", "تایلند", "Thailand"),
  c("TN", "تونس", "Tunisia"),
  c("TR", "ترکیه", "Turkey"),
  c("TM", "ترکمنستان", "Turkmenistan"),
  c("UA", "اوکراین", "Ukraine"),
  c("AE", "امارات متحده عربی", "United Arab Emirates"),
  c("GB", "بریتانیا", "United Kingdom"),
  c("US", "ایالات متحده آمریکا", "United States"),
  c("UZ", "ازبکستان", "Uzbekistan"),
  c("VE", "ونزوئلا", "Venezuela"),
  c("VN", "ویتنام", "Vietnam"),
  c("YE", "یمن", "Yemen"),
  c("SD", "سودان", "Sudan"),
  c("KP", "کره شمالی", "North Korea"),
  c("ENG", "انگلیس", "England"),
  c("SCT", "اسکاتلند", "Scotland"),
] as const;

export const DEFAULT_NATIONALITY = "IR";

export function isCountryCode(value: string | null | undefined): boolean {
  if (!value) return false;
  return COUNTRIES.some((x) => x.code === value);
}

export function countryLabel(
  code: string | null | undefined,
  locale: "fa" | "en" = "fa",
): string {
  const found = COUNTRIES.find((x) => x.code === code);
  if (!found) return code ?? "";
  return locale === "en" ? found.labelEn : found.labelFa;
}

export function searchCountries(
  query: string,
  limit = 40,
  usage?: Record<string, number>,
): CountryOption[] {
  const q = query.trim().toLowerCase();
  const base = !q
    ? [...COUNTRIES]
    : COUNTRIES.filter((x) => {
        const blob = `${x.labelFa} ${x.labelEn} ${x.code}`.toLowerCase();
        return blob.includes(q);
      });
  if (usage) {
    base.sort((a, b) => (usage[b.code] ?? 0) - (usage[a.code] ?? 0) || a.labelFa.localeCompare(b.labelFa, "fa"));
  }
  return base.slice(0, limit);
}
