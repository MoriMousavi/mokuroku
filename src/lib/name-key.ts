/**
 * Normalize names for matching across the shared directory
 * (people, publishers, bookstores). Pure and browser-safe.
 *
 * Folds Persian/Arabic letter variants, treats ZWNJ as a space, strips bidi marks/diacritics/punctuation,
 * unifies digits and case, and collapses whitespace.
 */
export function normalizeNameKey(raw: string | null | undefined): string {
  return (raw ?? "")
    .normalize("NFKC")
    .replace(/[\u200C\u00A0]/g, " ")
    .replace(/[\u200B\u200D-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/[\u0640\u064B-\u065F\u0670]/g, "")
    .replace(/ي|ى/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ۀ/g, "ه")
    .replace(/[أإآ]/g, "ا")
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("fa");
}

/** Encode a set of keys into one searchable column value: `|k1|k2|`. */
export function encodeNameKeys(keys: Iterable<string>): string {
  const unique = new Set<string>();
  for (const key of keys) {
    const clean = key.replace(/\|/g, " ").trim();
    if (clean) unique.add(clean);
  }
  return unique.size === 0 ? "" : `|${[...unique].join("|")}|`;
}

export function decodeNameKeys(encoded: string | null | undefined): string[] {
  return (encoded ?? "").split("|").filter(Boolean);
}

/** Drop spaces for Persian compounds typed with/without فاصله or نیم‌فاصله. */
export function compactNameKey(raw: string | null | undefined): string {
  return normalizeNameKey(raw).replace(/\s+/g, "");
}

/** True when every whitespace-separated token of the query is found in the keys. */
export function nameKeysMatchQuery(
  encodedKeys: string,
  query: string,
): boolean {
  const q = normalizeNameKey(query);
  if (!q) return true;
  if (q.split(" ").every((token) => encodedKeys.includes(token))) return true;
  // Also accept compacted forms: «محمدعلی» ↔ «محمد علی» / «محمد‌علی».
  const compactQ = compactNameKey(q);
  if (!compactQ) return false;
  const compactKeys = compactNameKey(encodedKeys);
  return compactKeys.includes(compactQ);
}

/**
 * Match a free-text query against any of the display name fields
 * (token AND compact), independent of a stored NameKeys column.
 */
export function personNamesMatchQuery(
  names: Array<string | null | undefined>,
  query: string,
): boolean {
  const q = normalizeNameKey(query);
  if (!q) return true;
  const blob = normalizeNameKey(names.filter(Boolean).join(" "));
  if (!blob) return false;
  if (q.split(" ").every((token) => blob.includes(token))) return true;
  const compactQ = compactNameKey(q);
  return !!compactQ && compactNameKey(blob).includes(compactQ);
}

/** Escape a key for use inside a SQL LIKE pattern (default backslash escape). */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
