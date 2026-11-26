/**
 * Local inappropriate-name check (Persian + English denylist).
 * Real AI language moderation comes later — this must not block normal UX.
 * Returns `ok` | `rejected` (flagged reserved for future AI soft-warn).
 */
const DENYLIST = [
  // English
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "cunt",
  "dick",
  "porn",
  "sex",
  "nigger",
  "faggot",
  // Persian (common insults — keep short; expand later)
  "کیر",
  "کس",
  "کون",
  "جنده",
  "حرومزاده",
  "حرومی",
  "لاشی",
  "گوه",
  "عن",
  "مادرجنده",
];

const ALLOWED_PHRASES = ["کس و کار", "کسب و کار", "کسب‌وکار", "کسب وکار"];

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/ك/g, "ک")
    .replace(/ي/g, "ی")
    .replace(/\u200c/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(input: string): string[] {
  return input.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

export type NameModerationStatus = "ok" | "flagged" | "rejected";

export function moderateLibraryName(name: string): {
  status: NameModerationStatus;
  reason?: string;
} {
  const trimmed = name.trim();
  if (!trimmed) {
    return { status: "rejected", reason: "empty" };
  }

  let normalized = normalize(trimmed);
  for (const phrase of ALLOWED_PHRASES) {
    normalized = normalized.split(normalize(phrase)).join(" ");
  }
  const tokens = new Set(tokenize(normalized));
  for (const word of DENYLIST) {
    if (tokens.has(normalize(word))) {
      return { status: "rejected", reason: "inappropriate" };
    }
  }

  return { status: "ok" };
}
