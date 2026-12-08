import { parseStringList, serializeStringList } from "@/lib/catalogs/book-catalogs";
import { countryLabel, isCountryCode } from "@/lib/catalogs/countries";

/** Compose a display Residence from country + city, with BirthPlace fallback. */
export function composeResidence(input: {
  residenceCountry?: string | null;
  residenceCity?: string | null;
  birthPlace?: string | null;
  residence?: string | null;
}): string {
  const city = (input.residenceCity ?? "").trim();
  const countryCode = (input.residenceCountry ?? "").trim();
  const country = isCountryCode(countryCode)
    ? countryLabel(countryCode)
    : countryCode;
  const parts = [city, country].filter(Boolean);
  if (parts.length > 0) return parts.join("، ");
  const explicit = (input.residence ?? "").trim();
  if (explicit) return explicit;
  return (input.birthPlace ?? "").trim();
}

export function composePlace(input: {
  city?: string | null;
  country?: string | null;
  fallback?: string | null;
}): string {
  const city = (input.city ?? "").trim();
  const countryCode = (input.country ?? "").trim();
  const country = isCountryCode(countryCode)
    ? countryLabel(countryCode)
    : countryCode;
  const parts = [city, country].filter(Boolean);
  if (parts.length > 0) return parts.join("، ");
  return (input.fallback ?? "").trim();
}

export function parseAwardList(raw: string | null | undefined): string[] {
  return parseStringList(raw);
}

export function serializeAwardList(values: string[]): string {
  return serializeStringList(
    values.map((v) => v.trim()).filter(Boolean).slice(0, 40),
  );
}

export function parseTitleList(raw: string | null | undefined): string[] {
  return parseStringList(raw);
}

export function serializeTitleList(values: string[]): string {
  return serializeStringList(
    values.map((v) => v.trim()).filter(Boolean).slice(0, 40),
  );
}

/** Extract a Gregorian year from DeathDate (`980`, `0980`, `2020-05-01`). */
export function deathYearFromDate(
  deathDate: string | null | undefined,
): number | null {
  const raw = (deathDate ?? "").trim();
  if (!raw) return null;
  const iso = /^(\d{1,4})-/.exec(raw);
  if (iso) {
    const y = Number(iso[1]);
    return Number.isInteger(y) && y >= 1 && y <= 9999 ? y : null;
  }
  if (/^\d{1,4}$/.test(raw)) {
    const y = Number(raw);
    return Number.isInteger(y) && y >= 1 && y <= 9999 ? y : null;
  }
  return null;
}

export function normalizeDeathDate(
  value: string | null | undefined,
): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  if (/^\d{1,4}$/.test(raw)) return String(Number(raw));
  if (/^\d{1,4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return raw.slice(0, 32);
}

/** Age at death when both birth year and death date are known. */
export function ageAtDeath(
  birthYearGregorian: number | null | undefined,
  deathDate: string | null | undefined,
  flags?: { birthBeforeChrist?: boolean; deathBeforeChrist?: boolean },
): number | null {
  const deathYear = deathYearFromDate(deathDate);
  if (
    birthYearGregorian == null ||
    !Number.isInteger(birthYearGregorian) ||
    deathYear == null
  ) {
    return null;
  }
  const birthBce = flags?.birthBeforeChrist === true;
  const deathBce = flags?.deathBeforeChrist === true;
  let age: number;
  if (birthBce && deathBce) age = birthYearGregorian - deathYear;
  else if (birthBce && !deathBce) age = birthYearGregorian + deathYear - 1;
  else if (!birthBce && deathBce) return null;
  else age = deathYear - birthYearGregorian;
  if (age < 0 || age > 200) return null;
  return age;
}

/** Regional-indicator flag emoji from ISO 3166-1 alpha-2 (and ENG/SCT). */
export function countryFlagEmoji(code: string | null | undefined): string {
  const c = (code ?? "").trim().toUpperCase();
  if (c === "ENG" || c === "SCT") {
    return countryFlagEmoji("GB");
  }
  if (!/^[A-Z]{2}$/.test(c)) return "";
  return String.fromCodePoint(
    ...[...c].map((ch) => 0x1f1e6 - 65 + ch.charCodeAt(0)),
  );
}
