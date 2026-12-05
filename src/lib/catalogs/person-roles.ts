import type { CatalogOption } from "@/lib/catalogs/book-catalogs";
import { PERSON_KINDS, type PersonKind } from "@/lib/db/schema";
import { parseStringList, serializeStringList } from "@/lib/catalogs/book-catalogs";

/** Role chips for people (extensible catalog; PersonKind stays in sync). */
export const PERSON_ROLE_OPTIONS: readonly CatalogOption[] = [
  { value: "author", labelFa: "نویسنده", labelEn: "Author" },
  { value: "poet", labelFa: "شاعر", labelEn: "Poet" },
  { value: "translator", labelFa: "مترجم", labelEn: "Translator" },
  { value: "playwright", labelFa: "نمایشنامه‌نویس", labelEn: "Playwright" },
  {
    value: "screenwriter",
    labelFa: "فیلمنامه‌نویس",
    labelEn: "Screenwriter",
  },
  { value: "philosopher", labelFa: "فیلسوف", labelEn: "Philosopher" },
  {
    value: "literary_critic",
    labelFa: "منتقد ادبی",
    labelEn: "Literary critic",
  },
  { value: "historian", labelFa: "تاریخ‌نگار", labelEn: "Historian" },
  { value: "sociologist", labelFa: "جامعه‌شناس", labelEn: "Sociologist" },
  { value: "psychologist", labelFa: "روان‌شناس", labelEn: "Psychologist" },
  { value: "composer", labelFa: "آهنگساز", labelEn: "Composer" },
  { value: "traveler", labelFa: "جهانگرد", labelEn: "Traveler / explorer" },
  { value: "corrector", labelFa: "مصحح", labelEn: "Corrector" },
  { value: "compiler", labelFa: "گردآورنده", labelEn: "Compiler / collector" },
  { value: "editor", labelFa: "ویراستار", labelEn: "Editor" },
  { value: "other", labelFa: "سایر", labelEn: "Other" },
] as const;

export function parsePersonRoles(raw: string | null | undefined): PersonKind[] {
  const list = parseStringList(raw);
  const allowed = new Set<string>(PERSON_KINDS);
  const out: PersonKind[] = [];
  for (const item of list) {
    if (allowed.has(item) && !out.includes(item as PersonKind)) {
      out.push(item as PersonKind);
    }
  }
  return out;
}

export function serializePersonRoles(roles: string[]): string {
  const allowed = new Set<string>(PERSON_KINDS);
  const clean = roles.filter((r) => allowed.has(r));
  return serializeStringList(clean);
}

export function primaryPersonRole(roles: string[]): PersonKind {
  const allowed = new Set<string>(PERSON_KINDS);
  for (const r of roles) {
    if (allowed.has(r)) return r as PersonKind;
  }
  return "author";
}

/** Prefer Roles JSON; fall back to legacy PersonKind. */
export function rolesFromPerson(person: {
  Roles?: string | null;
  PersonKind?: string | null;
}): PersonKind[] {
  const fromJson = parsePersonRoles(person.Roles);
  if (fromJson.length > 0) return fromJson;
  const kind = person.PersonKind;
  if (kind && (PERSON_KINDS as readonly string[]).includes(kind)) {
    return [kind as PersonKind];
  }
  return ["author"];
}
