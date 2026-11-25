/**
 * Structured cast list for a book (stored as JSON in Books.Characters).
 * Fields are limited to what helps follow/remember the story.
 */
export type BookCharacterGender =
  | ""
  | "female"
  | "male"
  | "nonbinary"
  | "unknown";

export type BookCharacterRole =
  | ""
  | "protagonist"
  | "antagonist"
  | "narrator"
  | "mentor"
  | "supporting"
  | "other";

export type BookCharacter = {
  id: string;
  name: string;
  /** Role in the story (قهرمان، راوی، …). */
  role: BookCharacterRole;
  gender: BookCharacterGender;
  /** Age or life stage — free text (e.g. "۱۴", "نوجوان", "میانسال"). */
  age: string;
  /** One short line: trait or why they matter for understanding the book. */
  note: string;
};

export const BOOK_CHARACTER_ROLES: ReadonlyArray<{
  value: BookCharacterRole;
  labelFa: string;
  labelEn: string;
}> = [
  { value: "protagonist", labelFa: "قهرمان / شخصیت اصلی", labelEn: "Protagonist" },
  { value: "antagonist", labelFa: "ضدقهرمان", labelEn: "Antagonist" },
  { value: "narrator", labelFa: "راوی", labelEn: "Narrator" },
  { value: "mentor", labelFa: "راهنما / مرشد", labelEn: "Mentor" },
  { value: "supporting", labelFa: "شخصیت فرعی", labelEn: "Supporting" },
  { value: "other", labelFa: "سایر", labelEn: "Other" },
];

export const BOOK_CHARACTER_GENDERS: ReadonlyArray<{
  value: BookCharacterGender;
  labelFa: string;
  labelEn: string;
}> = [
  { value: "female", labelFa: "زن", labelEn: "Female" },
  { value: "male", labelFa: "مرد", labelEn: "Male" },
  { value: "nonbinary", labelFa: "غیردوگانه", labelEn: "Non-binary" },
  { value: "unknown", labelFa: "نامشخص", labelEn: "Unspecified" },
];

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `c-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`;
}

export function emptyBookCharacter(): BookCharacter {
  return {
    id: newId(),
    name: "",
    role: "",
    gender: "",
    age: "",
    note: "",
  };
}

export function parseBookCharacters(raw: string | null | undefined): BookCharacter[] {
  const t = (raw ?? "").trim();
  if (!t) return [];
  try {
    const parsed = JSON.parse(t) as unknown;
    if (Array.isArray(parsed)) {
      return parsed
        .map((row, index) => normalizeCharacter(row, index))
        .filter((c): c is BookCharacter => c !== null);
    }
  } catch {
    /* legacy free text → one note row */
  }
  return [
    {
      id: newId(),
      name: t.slice(0, 120),
      role: "other",
      gender: "",
      age: "",
      note: t.length > 120 ? t : "",
    },
  ];
}

function normalizeCharacter(row: unknown, index: number): BookCharacter | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const name = String(r.name ?? "").trim();
  if (!name && !String(r.note ?? "").trim()) return null;
  const roleRaw = String(r.role ?? "");
  const genderRaw = String(r.gender ?? "");
  const role = BOOK_CHARACTER_ROLES.some((x) => x.value === roleRaw)
    ? (roleRaw as BookCharacterRole)
    : roleRaw
      ? "other"
      : "";
  const gender = BOOK_CHARACTER_GENDERS.some((x) => x.value === genderRaw)
    ? (genderRaw as BookCharacterGender)
    : "";
  return {
    id: String(r.id ?? `c-${index}-${newId().slice(0, 8)}`),
    name,
    role,
    gender,
    age: String(r.age ?? "").trim().slice(0, 40),
    note: String(r.note ?? "").trim().slice(0, 500),
  };
}

export function serializeBookCharacters(list: BookCharacter[]): string {
  const cleaned = list
    .map((c) => ({
      id: c.id || newId(),
      name: c.name.trim().slice(0, 120),
      role: c.role,
      gender: c.gender,
      age: c.age.trim().slice(0, 40),
      note: c.note.trim().slice(0, 500),
    }))
    .filter((c) => c.name.length > 0);
  if (cleaned.length === 0) return "";
  return JSON.stringify(cleaned);
}
