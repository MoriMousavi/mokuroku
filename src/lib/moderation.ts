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

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/\u200c/g, "") // ZWNJ
    .replace(/\s+/g, " ")
    .trim();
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

  const normalized = normalize(trimmed);
  for (const word of DENYLIST) {
    if (normalized.includes(normalize(word))) {
      return { status: "rejected", reason: "inappropriate" };
    }
  }

  return { status: "ok" };
}
