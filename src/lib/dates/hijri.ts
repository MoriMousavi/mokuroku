/**
 * Tabular Hijri (Islamic lunar) year conversion.
 * Mid-year anchor: 1 July Gregorian, matching the Jalali year helper.
 */

function gregorianToJd(gy: number, gm: number, gd: number): number {
  const a = Math.floor((14 - gm) / 12);
  const y = gy + 4800 - a;
  const m = gm + 12 * a - 3;
  return (
    gd +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

function jdToHijriYear(jd: number): number | null {
  if (!Number.isFinite(jd)) return null;
  let l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  const hy = 30 * n + j - 30;
  if (!Number.isInteger(hy) || hy < 1 || hy > 9999) return null;
  return hy;
}

function hijriToJd(hy: number): number | null {
  if (!Number.isInteger(hy) || hy < 1 || hy > 9999) return null;
  // 1 Muharram of the Hijri year (tabular).
  return Math.floor((11 * hy + 3) / 30) + 354 * hy + 1948439 - 385;
}

function jdToGregorianYear(jd: number): number | null {
  const z = Math.floor(jd + 0.5);
  const a = Math.floor((z - 1867216.25) / 36524.25);
  const b = z + 1 + a - Math.floor(a / 4);
  const c = b + 1524;
  const d = Math.floor((c - 122.1) / 365.25);
  const year = d - 4716;
  if (!Number.isInteger(year) || year < 1 || year > 9999) return null;
  return year;
}

export function gregorianYearToHijriYear(gy: number): number | null {
  if (!Number.isInteger(gy) || gy < 622 || gy > 9999) return null;
  try {
    return jdToHijriYear(gregorianToJd(gy, 7, 1));
  } catch {
    return null;
  }
}

export function hijriYearToGregorianYear(hy: number): number | null {
  const jd = hijriToJd(hy);
  if (jd == null) return null;
  let approx: number | null;
  try {
    approx = jdToGregorianYear(jd);
  } catch {
    return null;
  }
  if (approx == null) return null;
  // Prefer the Gregorian year whose 1 July falls in this Hijri year,
  // so year-only conversion round-trips with gregorianYearToHijriYear.
  for (const g of [approx - 1, approx, approx + 1, approx + 2]) {
    if (gregorianYearToHijriYear(g) === hy) return g;
  }
  return approx >= 1 && approx <= 9999 ? approx : null;
}

export function isValidHijriYear(value: number | null | undefined): boolean {
  return (
    value != null &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 9999 &&
    hijriYearToGregorianYear(value) != null
  );
}
