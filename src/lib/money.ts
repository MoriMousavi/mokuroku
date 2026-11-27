import { DEFAULT_CURRENCY } from "@/lib/catalogs/book-catalogs";

/** Parse user money text into integer amount (whole units, e.g. IRR rials). */
export function parseMoneyAmount(
  raw: string | number | null | undefined,
): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return Math.round(raw);
  }
  const digits = raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[^0-9]/g, "");
  if (!digits) return null;
  const n = Number(digits);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

/** Format integer amount with Persian/locale thousand separators. */
export function formatMoneyAmount(
  amount: number | null | undefined,
  locale: "fa" | "en" = "fa",
): string {
  if (amount === null || amount === undefined) return "";
  try {
    return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : "en-US").format(
      amount,
    );
  } catch {
    return String(amount);
  }
}

export function moneyCurrencyOrDefault(
  value: string | null | undefined,
): string {
  const v = (value ?? "").trim().toUpperCase();
  return v || DEFAULT_CURRENCY;
}

const ONES = [
  "",
  "یک",
  "دو",
  "سه",
  "چهار",
  "پنج",
  "شش",
  "هفت",
  "هشت",
  "نه",
];
const TEENS = [
  "ده",
  "یازده",
  "دوازده",
  "سیزده",
  "چهارده",
  "پانزده",
  "شانزده",
  "هفده",
  "هجده",
  "نوزده",
];
const TENS = [
  "",
  "",
  "بیست",
  "سی",
  "چهل",
  "پنجاه",
  "شصت",
  "هفتاد",
  "هشتاد",
  "نود",
];
const HUNDREDS = [
  "",
  "صد",
  "دویست",
  "سیصد",
  "چهارصد",
  "پانصد",
  "ششصد",
  "هفتصد",
  "هشتصد",
  "نهصد",
];
const SCALES = ["", "هزار", "میلیون", "میلیارد", "تریلیون"];

function threeDigitsToWords(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h > 0) parts.push(HUNDREDS[h]!);
  if (rem >= 10 && rem < 20) {
    parts.push(TEENS[rem - 10]!);
  } else {
    const t = Math.floor(rem / 10);
    const o = rem % 10;
    if (t > 0) parts.push(TENS[t]!);
    if (o > 0) parts.push(ONES[o]!);
  }
  return parts.join(" و ");
}

/** Convert non-negative integer to Persian words (no currency suffix). */
export function amountToPersianWords(
  amount: number | null | undefined,
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "";
  }
  const n = Math.round(amount);
  if (n < 0) return "";
  if (n === 0) return "صفر";

  const chunks: string[] = [];
  let rest = n;
  let scale = 0;
  while (rest > 0 && scale < SCALES.length) {
    const chunk = rest % 1000;
    if (chunk > 0) {
      const words = threeDigitsToWords(chunk);
      const scaleName = SCALES[scale]!;
      chunks.unshift(scaleName ? `${words} ${scaleName}` : words);
    }
    rest = Math.floor(rest / 1000);
    scale += 1;
  }
  return chunks.join(" و ");
}

/** 1 toman = 10 rials. */
export function rialsToToman(rials: number): number {
  return Math.floor(rials / 10);
}

/**
 * Live hint under price inputs: rials in words + toman (numeric + words).
 * Example: «یک میلیون و دویست هزار ریال · ۱۲۰٬۰۰۰ تومان (صد و بیست هزار تومان)»
 */
export function formatRialTomanHint(
  rials: number | null | undefined,
): string {
  if (rials === null || rials === undefined || !Number.isFinite(rials)) {
    return "";
  }
  const n = Math.round(rials);
  if (n < 0) return "";
  const rialWords = amountToPersianWords(n);
  const toman = rialsToToman(n);
  const tomanNum = formatMoneyAmount(toman, "fa");
  const tomanWords = amountToPersianWords(toman);
  if (n === 0) return "صفر ریال · ۰ تومان";
  return `${rialWords} ریال · ${tomanNum} تومان (${tomanWords} تومان)`;
}

/** «صد هزار تومان» style label for a toman amount. */
export function formatTomanWords(toman: number | null | undefined): string {
  if (toman === null || toman === undefined || !Number.isFinite(toman) || toman < 0) {
    return "";
  }
  return `${amountToPersianWords(toman)} تومان`;
}