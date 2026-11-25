import {
  toJalaali,
  toGregorian,
  isValidJalaaliDate,
  jalaaliMonthLength,
} from "jalaali-js";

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

export function formatJalaliDisplay(
  iso: string | null | undefined,
): string {
  const j = isoToJalali(iso);
  if (!j) return "";
  return `${j.jy}/${String(j.jm).padStart(2, "0")}/${String(j.jd).padStart(2, "0")}`;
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
