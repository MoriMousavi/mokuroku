/** Book rating scale: 0–10 inclusive, half-point steps. */
export const RATING_MIN = 0;
export const RATING_MAX = 10;
export const RATING_STEP = 0.5;

export function normalizeRating(
  raw: number | null | undefined,
): number | null {
  if (raw === null || raw === undefined) return null;
  if (!Number.isFinite(raw)) return null;
  const stepped = Math.round(raw / RATING_STEP) * RATING_STEP;
  if (stepped < RATING_MIN || stepped > RATING_MAX) return null;
  // Avoid -0 / floating noise
  return Math.round(stepped * 10) / 10;
}

export function isValidRating(raw: number | null | undefined): boolean {
  if (raw === null || raw === undefined) return true;
  return normalizeRating(raw) === raw || normalizeRating(raw) !== null;
}

/** Display: 8 → "8", 8.5 → "8.5" (Persian digits optional via locale). */
export function formatRatingDisplay(
  value: number | null | undefined,
  locale: "fa" | "en" = "fa",
): string {
  const n = normalizeRating(value ?? null);
  if (n === null) return "";
  const isHalf = Math.abs(n % 1) > 0.01;
  if (!isHalf) {
    return locale === "fa"
      ? new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 }).format(n)
      : String(Math.round(n));
  }
  return locale === "fa"
    ? new Intl.NumberFormat("fa-IR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(n)
    : n.toFixed(1);
}

/** Parse manual input; accepts "۸٫۵", "8.5", "8". */
export function parseRatingInput(raw: string): number | null {
  const t = raw
    .trim()
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/,/g, ".");
  if (!t) return null;
  const n = Number(t);
  return normalizeRating(n);
}
