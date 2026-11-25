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
  const digits = raw.replace(/[^\d]/g, "");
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
