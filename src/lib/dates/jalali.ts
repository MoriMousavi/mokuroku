import {
  toJalaali,
  toGregorian,
  isValidJalaaliDate,
  jalaaliMonthLength,
} from "jalaali-js";
import {
  gregorianYearToHijriYear,
  hijriYearToGregorianYear,
  isValidHijriYear,
} from "@/lib/dates/hijri";

export type JalaliParts = { jy: number; jm: number; jd: number };

/** Store dates as ISO calendar date `YYYY-MM-DD` (Gregorian). */
export function toIsoDate(
  year: number,
  month: number,
  day: number,
): string {
  const y = String(year).padStart(4, "0");
  const m = String(month).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(
  value: string | null | undefined,
): { gy: number; gm: number; gd: number } | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!m) return null;
  const gy = Number(m[1]);
  const gm = Number(m[2]);
  const gd = Number(m[3]);
  if (!gy || gm < 1 || gm > 12 || gd < 1 || gd > 31) return null;
  return { gy, gm, gd };
}

export function gregorianToJalali(
  gy: number,
  gm: number,
  gd: number,
): JalaliParts {
  return toJalaali(gy, gm, gd);
}

export function jalaliToGregorian(
  jy: number,
  jm: number,
  jd: number,
): { gy: number; gm: number; gd: number } {
  return toGregorian(jy, jm, jd);
}

export function isoToJalali(iso: string | null | undefined): JalaliParts | null {
  const g = parseIsoDate(iso);
  if (!g) return null;
  return gregorianToJalali(g.gy, g.gm, g.gd);
}

export function jalaliToIso(jy: number, jm: number, jd: number): string | null {
  if (!isValidJalaaliDate(jy, jm, jd)) return null;
  const g = jalaliToGregorian(jy, jm, jd);
  return toIsoDate(g.gy, g.gm, g.gd);
}

/** Saturday=0 … Friday=6 (Iran week start). */
export const JALALI_WEEKDAY_NAMES_FA = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
] as const;

export function jalaliWeekdayIndex(jy: number, jm: number, jd: number): number {
  const iso = jalaliToIso(jy, jm, jd);
  if (!iso) return 0;
  const g = parseIsoDate(iso);
  if (!g) return 0;
  const date = new Date(Date.UTC(g.gy, g.gm - 1, g.gd));
  // JS: Sun=0 … Sat=6 → shift so Sat=0.
  return (date.getUTCDay() + 1) % 7;
}

export function jalaliWeekdayName(jy: number, jm: number, jd: number): string {
  return JALALI_WEEKDAY_NAMES_FA[jalaliWeekdayIndex(jy, jm, jd)]!;
}

/** e.g. `شنبه 1397/01/01` — weekday always included for start/end pickers. */
export function formatJalaliDisplay(
  iso: string | null | undefined,
): string {
  const j = isoToJalali(iso);
  if (!j) return "";
  const date = `${j.jy}/${String(j.jm).padStart(2, "0")}/${String(j.jd).padStart(2, "0")}`;
  return `${jalaliWeekdayName(j.jy, j.jm, j.jd)} ${date}`;
}

export function compareIsoDates(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  const aa = (a ?? "").slice(0, 10);
  const bb = (b ?? "").slice(0, 10);
  if (!aa && !bb) return 0;
  if (!aa) return -1;
  if (!bb) return 1;
  return aa.localeCompare(bb);
}

/** Inclusive calendar-day span between two ISO dates; null if either missing/invalid. */
export function inclusiveDaySpan(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
): number | null {
  const a = parseIsoDate(startIso);
  const b = parseIsoDate(endIso ?? startIso);
  if (!a || !b) return null;
  const start = Date.UTC(a.gy, a.gm - 1, a.gd);
  const end = Date.UTC(b.gy, b.gm - 1, b.gd);
  if (end < start) return null;
  return Math.floor((end - start) / 86_400_000) + 1;
}

export const JALALI_MONTH_NAMES_FA = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
] as const;

export function daysInJalaliMonth(jy: number, jm: number): number {
  return jalaaliMonthLength(jy, jm);
}

export function todayJalali(): JalaliParts {
  const now = new Date();
  return gregorianToJalali(
    now.getFullYear(),
    now.getMonth() + 1,
    now.getDate(),
  );
}

/** Mid-year anchor: 1 July Gregorian → Jalali year (deterministic, not approximate offset). */
export function gregorianYearToJalaliYear(gy: number): number | null {
  if (!Number.isInteger(gy) || gy < 1 || gy > 9999) return null;
  // jalaali-js throws RangeError for Julian days outside its table (partial
  // typed years like 1 / 19 / 194 while entering 1940 must not crash the UI).
  try {
    return gregorianToJalali(gy, 7, 1).jy;
  } catch {
    return null;
  }
}

/** Mid-year anchor: 1 Tir Jalali → Gregorian year. */
export function jalaliYearToGregorianYear(jy: number): number | null {
  if (!Number.isInteger(jy) || jy < 1 || jy > 9999) return null;
  try {
    if (!isValidJalaaliDate(jy, 4, 1)) return null;
    return jalaliToGregorian(jy, 4, 1).gy;
  } catch {
    return null;
  }
}

export function isValidGregorianYear(value: number | null | undefined): boolean {
  return (
    value != null &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 9999
  );
}

export function isValidJalaliYear(value: number | null | undefined): boolean {
  return (
    value != null &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 9999 &&
    isValidJalaaliDate(value, 1, 1)
  );
}

/**
 * Both empty → ok.
 * One filled → ok.
 * Both filled → must match mid-year conversion both directions.
 */
export function birthYearsCompatible(
  gregorian: number | null | undefined,
  jalali: number | null | undefined,
): boolean {
  const hasG = gregorian != null;
  const hasJ = jalali != null;
  if (!hasG && !hasJ) return true;
  if (hasG && !isValidGregorianYear(gregorian)) return false;
  if (hasJ && !isValidJalaliYear(jalali)) return false;
  if (hasG && !hasJ) return true;
  if (hasJ && !hasG) return true;
  const jFromG = gregorianYearToJalaliYear(gregorian!);
  const gFromJ = jalaliYearToGregorianYear(jalali!);
  return jFromG === jalali && gFromJ === gregorian;
}

/**
 * Gregorian, Jalali, and Hijri years. Empty fields are fine.
 * A Hijri year matches when it shares a mid-year anchor with the Gregorian year.
 */
export function yearsCompatible(
  gregorian: number | null | undefined,
  jalali: number | null | undefined,
  hijri: number | null | undefined,
): boolean {
  if (!birthYearsCompatible(gregorian, jalali)) return false;
  if (hijri == null) return true;
  if (!isValidHijriYear(hijri)) return false;
  const gy =
    gregorian ??
    (jalali != null ? jalaliYearToGregorianYear(jalali) : null);
  if (gy == null) return true;
  return (
    gregorianYearToHijriYear(gy) === hijri ||
    hijriYearToGregorianYear(hijri) === gy
  );
}
