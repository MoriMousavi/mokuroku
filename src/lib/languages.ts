/**
 * ISO 639-1 language catalog for Mokuroku.
 * Display names are Persian; stored values are lowercase ISO codes.
 */
export type LanguageOption = {
  code: string;
  nameFa: string;
  nameEn: string;
};

/** Curated full ISO 639-1 set used by the app (no free-text languages). */
export const ISO_639_1_LANGUAGES: readonly LanguageOption[] = [
  { code: "aa", nameFa: "آفاری", nameEn: "Afar" },
  { code: "ab", nameFa: "آبخازی", nameEn: "Abkhazian" },
  { code: "ae", nameFa: "اوستایی", nameEn: "Avestan" },
  { code: "af", nameFa: "آفریکانس", nameEn: "Afrikaans" },
  { code: "ak", nameFa: "آکان", nameEn: "Akan" },
  { code: "am", nameFa: "امهری", nameEn: "Amharic" },
  { code: "an", nameFa: "آراگونی", nameEn: "Aragonese" },
  { code: "ar", nameFa: "عربی", nameEn: "Arabic" },
  { code: "as", nameFa: "آسامی", nameEn: "Assamese" },
  { code: "av", nameFa: "آواری", nameEn: "Avaric" },
  { code: "ay", nameFa: "آیمارا", nameEn: "Aymara" },
  { code: "az", nameFa: "آذربایجانی", nameEn: "Azerbaijani" },
  { code: "ba", nameFa: "باشقیرد", nameEn: "Bashkir" },
  { code: "be", nameFa: "بلاروسی", nameEn: "Belarusian" },
  { code: "bg", nameFa: "بلغاری", nameEn: "Bulgarian" },
  { code: "bi", nameFa: "بیسلاما", nameEn: "Bislama" },
  { code: "bm", nameFa: "بامبارا", nameEn: "Bambara" },
  { code: "bn", nameFa: "بنگالی", nameEn: "Bengali" },
  { code: "bo", nameFa: "تبتی", nameEn: "Tibetan" },
  { code: "br", nameFa: "برتون", nameEn: "Breton" },
  { code: "bs", nameFa: "بوسنیایی", nameEn: "Bosnian" },
  { code: "ca", nameFa: "کاتالان", nameEn: "Catalan" },
  { code: "ce", nameFa: "چچنی", nameEn: "Chechen" },
  { code: "ch", nameFa: "چامورو", nameEn: "Chamorro" },
  { code: "co", nameFa: "کورسی", nameEn: "Corsican" },
  { code: "cr", nameFa: "کری", nameEn: "Cree" },
  { code: "cs", nameFa: "چکی", nameEn: "Czech" },
  { code: "cu", nameFa: "اسلاوی کلیسایی", nameEn: "Church Slavic" },
  { code: "cv", nameFa: "چوواشی", nameEn: "Chuvash" },
  { code: "cy", nameFa: "ولزی", nameEn: "Welsh" },
  { code: "da", nameFa: "دانمارکی", nameEn: "Danish" },
  { code: "de", nameFa: "آلمانی", nameEn: "German" },
  { code: "dv", nameFa: "دیوهی", nameEn: "Divehi" },
  { code: "dz", nameFa: "دزونگخا", nameEn: "Dzongkha" },
  { code: "ee", nameFa: "اوه", nameEn: "Ewe" },
  { code: "el", nameFa: "یونانی", nameEn: "Greek" },
  { code: "en", nameFa: "انگلیسی", nameEn: "English" },
  { code: "eo", nameFa: "اسپرانتو", nameEn: "Esperanto" },
  { code: "es", nameFa: "اسپانیایی", nameEn: "Spanish" },
  { code: "et", nameFa: "استونیایی", nameEn: "Estonian" },
  { code: "eu", nameFa: "باسکی", nameEn: "Basque" },
  { code: "fa", nameFa: "فارسی", nameEn: "Persian" },
  { code: "ff", nameFa: "فولانی", nameEn: "Fulah" },
  { code: "fi", nameFa: "فنلاندی", nameEn: "Finnish" },
  { code: "fj", nameFa: "فیجیایی", nameEn: "Fijian" },
  { code: "fo", nameFa: "فارویی", nameEn: "Faroese" },
  { code: "fr", nameFa: "فرانسوی", nameEn: "French" },
  { code: "fy", nameFa: "فریسی غربی", nameEn: "Western Frisian" },
  { code: "ga", nameFa: "ایرلندی", nameEn: "Irish" },
  { code: "gd", nameFa: "گیلی اسکاتلندی", nameEn: "Scottish Gaelic" },
  { code: "gl", nameFa: "گالیسی", nameEn: "Galician" },
  { code: "gn", nameFa: "گوارانی", nameEn: "Guarani" },
  { code: "gu", nameFa: "گجراتی", nameEn: "Gujarati" },
  { code: "gv", nameFa: "مانکس", nameEn: "Manx" },
  { code: "ha", nameFa: "هوسا", nameEn: "Hausa" },
  { code: "he", nameFa: "عبری", nameEn: "Hebrew" },
  { code: "hi", nameFa: "هندی", nameEn: "Hindi" },
  { code: "ho", nameFa: "هیری موتو", nameEn: "Hiri Motu" },
  { code: "hr", nameFa: "کرواتی", nameEn: "Croatian" },
  { code: "ht", nameFa: "هائیتیایی", nameEn: "Haitian" },
  { code: "hu", nameFa: "مجاری", nameEn: "Hungarian" },
  { code: "hy", nameFa: "ارمنی", nameEn: "Armenian" },
  { code: "hz", nameFa: "هه‌ررو", nameEn: "Herero" },
  { code: "ia", nameFa: "اینترلینگوا", nameEn: "Interlingua" },
  { code: "id", nameFa: "اندونزیایی", nameEn: "Indonesian" },
  { code: "ie", nameFa: "اینترلینگه", nameEn: "Interlingue" },
  { code: "ig", nameFa: "ایگبو", nameEn: "Igbo" },
  { code: "ii", nameFa: "یی سیچوان", nameEn: "Sichuan Yi" },
  { code: "ik", nameFa: "اینوپیاق", nameEn: "Inupiaq" },
  { code: "io", nameFa: "ایدو", nameEn: "Ido" },
  { code: "is", nameFa: "ایسلندی", nameEn: "Icelandic" },
  { code: "it", nameFa: "ایتالیایی", nameEn: "Italian" },
  { code: "iu", nameFa: "اینوکتیتوت", nameEn: "Inuktitut" },
  { code: "ja", nameFa: "ژاپنی", nameEn: "Japanese" },
  { code: "jv", nameFa: "جاوه‌ای", nameEn: "Javanese" },
  { code: "ka", nameFa: "گرجی", nameEn: "Georgian" },
  { code: "kg", nameFa: "کنگو", nameEn: "Kongo" },
  { code: "ki", nameFa: "کیکویو", nameEn: "Kikuyu" },
  { code: "kj", nameFa: "کوان‌یاما", nameEn: "Kuanyama" },
  { code: "kk", nameFa: "قزاقی", nameEn: "Kazakh" },
  { code: "kl", nameFa: "گرینلندی", nameEn: "Kalaallisut" },
  { code: "km", nameFa: "خمری", nameEn: "Khmer" },
  { code: "kn", nameFa: "کانارا", nameEn: "Kannada" },
  { code: "ko", nameFa: "کره‌ای", nameEn: "Korean" },
  { code: "kr", nameFa: "کانوری", nameEn: "Kanuri" },
  { code: "ks", nameFa: "کشمیری", nameEn: "Kashmiri" },
  { code: "ku", nameFa: "کردی", nameEn: "Kurdish" },
  { code: "kv", nameFa: "کومی", nameEn: "Komi" },
  { code: "kw", nameFa: "کورنیش", nameEn: "Cornish" },
  { code: "ky", nameFa: "قرقیزی", nameEn: "Kirghiz" },
  { code: "la", nameFa: "لاتین", nameEn: "Latin" },
  { code: "lb", nameFa: "لوکزامبورگی", nameEn: "Luxembourgish" },
  { code: "lg", nameFa: "گاندا", nameEn: "Ganda" },
  { code: "li", nameFa: "لیمبورگی", nameEn: "Limburgan" },
  { code: "ln", nameFa: "لینگالا", nameEn: "Lingala" },
  { code: "lo", nameFa: "لائو", nameEn: "Lao" },
  { code: "lt", nameFa: "لیتوانیایی", nameEn: "Lithuanian" },
  { code: "lu", nameFa: "لوبا-کاتانگا", nameEn: "Luba-Katanga" },
  { code: "lv", nameFa: "لتونیایی", nameEn: "Latvian" },
  { code: "mg", nameFa: "مالاگاسی", nameEn: "Malagasy" },
  { code: "mh", nameFa: "مارشالی", nameEn: "Marshallese" },
  { code: "mi", nameFa: "مائوری", nameEn: "Maori" },
  { code: "mk", nameFa: "مقدونی", nameEn: "Macedonian" },
  { code: "ml", nameFa: "مالایالم", nameEn: "Malayalam" },
  { code: "mn", nameFa: "مغولی", nameEn: "Mongolian" },
  { code: "mr", nameFa: "مراتی", nameEn: "Marathi" },
  { code: "ms", nameFa: "مالایی", nameEn: "Malay" },
  { code: "mt", nameFa: "مالتی", nameEn: "Maltese" },
  { code: "my", nameFa: "برمه‌ای", nameEn: "Burmese" },
  { code: "na", nameFa: "نائورویی", nameEn: "Nauru" },
  { code: "nb", nameFa: "نروژی بوکمال", nameEn: "Norwegian Bokmål" },
  { code: "nd", nameFa: "ندبله شمالی", nameEn: "North Ndebele" },
  { code: "ne", nameFa: "نپالی", nameEn: "Nepali" },
  { code: "ng", nameFa: "ندونگا", nameEn: "Ndonga" },
  { code: "nl", nameFa: "هلندی", nameEn: "Dutch" },
  { code: "nn", nameFa: "نروژی نینورسک", nameEn: "Norwegian Nynorsk" },
  { code: "no", nameFa: "نروژی", nameEn: "Norwegian" },
  { code: "nr", nameFa: "ندبله جنوبی", nameEn: "South Ndebele" },
  { code: "nv", nameFa: "ناواهو", nameEn: "Navajo" },
  { code: "ny", nameFa: "چوا", nameEn: "Chichewa" },
  { code: "oc", nameFa: "اکسیتان", nameEn: "Occitan" },
  { code: "oj", nameFa: "اوجیبوا", nameEn: "Ojibwa" },
  { code: "om", nameFa: "اورومو", nameEn: "Oromo" },
  { code: "or", nameFa: "اوریه‌ای", nameEn: "Oriya" },
  { code: "os", nameFa: "آسی", nameEn: "Ossetian" },
  { code: "pa", nameFa: "پنجابی", nameEn: "Panjabi" },
  { code: "pi", nameFa: "پالی", nameEn: "Pali" },
  { code: "pl", nameFa: "لهستانی", nameEn: "Polish" },
  { code: "ps", nameFa: "پشتو", nameEn: "Pashto" },
  { code: "pt", nameFa: "پرتغالی", nameEn: "Portuguese" },
  { code: "qu", nameFa: "کچوا", nameEn: "Quechua" },
  { code: "rm", nameFa: "رومانش", nameEn: "Romansh" },
  { code: "rn", nameFa: "روندی", nameEn: "Rundi" },
  { code: "ro", nameFa: "رومانیایی", nameEn: "Romanian" },
  { code: "ru", nameFa: "روسی", nameEn: "Russian" },
  { code: "rw", nameFa: "کینیارواندا", nameEn: "Kinyarwanda" },
  { code: "sa", nameFa: "سانسکریت", nameEn: "Sanskrit" },
  { code: "sc", nameFa: "ساردینیایی", nameEn: "Sardinian" },
  { code: "sd", nameFa: "سندی", nameEn: "Sindhi" },
  { code: "se", nameFa: "سامی شمالی", nameEn: "Northern Sami" },
  { code: "sg", nameFa: "سانگو", nameEn: "Sango" },
  { code: "si", nameFa: "سینهالی", nameEn: "Sinhala" },
  { code: "sk", nameFa: "اسلواکی", nameEn: "Slovak" },
  { code: "sl", nameFa: "اسلوونیایی", nameEn: "Slovenian" },
  { code: "sm", nameFa: "ساموآیی", nameEn: "Samoan" },
  { code: "sn", nameFa: "شونا", nameEn: "Shona" },
  { code: "so", nameFa: "سومالیایی", nameEn: "Somali" },
  { code: "sq", nameFa: "آلبانیایی", nameEn: "Albanian" },
  { code: "sr", nameFa: "صربی", nameEn: "Serbian" },
  { code: "ss", nameFa: "سواتی", nameEn: "Swati" },
  { code: "st", nameFa: "سوتو جنوبی", nameEn: "Southern Sotho" },
  { code: "su", nameFa: "سوندایی", nameEn: "Sundanese" },
  { code: "sv", nameFa: "سوئدی", nameEn: "Swedish" },
  { code: "sw", nameFa: "سواحیلی", nameEn: "Swahili" },
  { code: "ta", nameFa: "تامیلی", nameEn: "Tamil" },
  { code: "te", nameFa: "تلوگو", nameEn: "Telugu" },
  { code: "tg", nameFa: "تاجیکی", nameEn: "Tajik" },
  { code: "th", nameFa: "تایلندی", nameEn: "Thai" },
  { code: "ti", nameFa: "تیگرینیا", nameEn: "Tigrinya" },
  { code: "tk", nameFa: "ترکمنی", nameEn: "Turkmen" },
  { code: "tl", nameFa: "تاگالوگ", nameEn: "Tagalog" },
  { code: "tn", nameFa: "تسوانا", nameEn: "Tswana" },
  { code: "to", nameFa: "تونگایی", nameEn: "Tonga" },
  { code: "tr", nameFa: "ترکی", nameEn: "Turkish" },
  { code: "ts", nameFa: "تسونگا", nameEn: "Tsonga" },
  { code: "tt", nameFa: "تاتاری", nameEn: "Tatar" },
  { code: "tw", nameFa: "توی", nameEn: "Twi" },
  { code: "ty", nameFa: "تاهیتیایی", nameEn: "Tahitian" },
  { code: "ug", nameFa: "اویغوری", nameEn: "Uighur" },
  { code: "uk", nameFa: "اوکراینی", nameEn: "Ukrainian" },
  { code: "ur", nameFa: "اردو", nameEn: "Urdu" },
  { code: "uz", nameFa: "ازبکی", nameEn: "Uzbek" },
  { code: "ve", nameFa: "وندا", nameEn: "Venda" },
  { code: "vi", nameFa: "ویتنامی", nameEn: "Vietnamese" },
  { code: "vo", nameFa: "ولاپوک", nameEn: "Volapük" },
  { code: "wa", nameFa: "والون", nameEn: "Walloon" },
  { code: "wo", nameFa: "ولوف", nameEn: "Wolof" },
  { code: "xh", nameFa: "خوسا", nameEn: "Xhosa" },
  { code: "yi", nameFa: "یدی", nameEn: "Yiddish" },
  { code: "yo", nameFa: "یوروبا", nameEn: "Yoruba" },
  { code: "za", nameFa: "ژوانگ", nameEn: "Zhuang" },
  { code: "zh", nameFa: "چینی", nameEn: "Chinese" },
  { code: "zu", nameFa: "زولو", nameEn: "Zulu" },
] as const;

const byCode = new Map(
  ISO_639_1_LANGUAGES.map((lang) => [lang.code, lang] as const),
);

export const DEFAULT_LANGUAGE_CODE = "fa";

export function isValidLanguageCode(code: string | null | undefined): boolean {
  if (!code) return false;
  return byCode.has(code.trim().toLowerCase());
}

/** Normalize to a known ISO code or fall back. */
export function normalizeLanguageCode(
  code: string | null | undefined,
  fallback: string = DEFAULT_LANGUAGE_CODE,
): string {
  const raw = (code ?? "").trim().toLowerCase();
  if (raw && byCode.has(raw)) return raw;
  const fb = (fallback ?? "").trim().toLowerCase();
  if (fb && byCode.has(fb)) return fb;
  if (!fb) return "";
  return DEFAULT_LANGUAGE_CODE;
}

export function languageLabelFa(code: string | null | undefined): string {
  const normalized = (code ?? "").trim().toLowerCase();
  return byCode.get(normalized)?.nameFa ?? normalized;
}

export function findLanguage(code: string | null | undefined) {
  return byCode.get((code ?? "").trim().toLowerCase()) ?? null;
}

export function searchLanguages(query: string, limit = 40): LanguageOption[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    // Prefer common picks first when browsing empty.
    const preferred = [
      "fa",
      "en",
      "ar",
      "fr",
      "de",
      "ru",
      "es",
      "tr",
      "it",
      "zh",
      "ja",
      "ko",
      "hi",
      "ur",
      "ku",
      "az",
    ];
    const head = preferred
      .map((c) => byCode.get(c))
      .filter((x): x is LanguageOption => !!x);
    const rest = ISO_639_1_LANGUAGES.filter((l) => !preferred.includes(l.code));
    return [...head, ...rest].slice(0, limit);
  }
  const scored = ISO_639_1_LANGUAGES.map((lang) => {
    const code = lang.code;
    const fa = lang.nameFa.toLowerCase();
    const en = lang.nameEn.toLowerCase();
    let score = 0;
    if (code === q) score = 100;
    else if (code.startsWith(q)) score = 90;
    else if (fa.startsWith(q) || en.startsWith(q)) score = 80;
    else if (fa.includes(q) || en.includes(q) || code.includes(q)) score = 50;
    return { lang, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.lang.nameFa.localeCompare(b.lang.nameFa, "fa"));
  return scored.slice(0, limit).map((x) => x.lang);
}
