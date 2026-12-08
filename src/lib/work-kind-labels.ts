import {
  BOOK_TYPE_SEEDS,
  LEGACY_WORK_KIND_TO_CODE,
} from "@/lib/book-types-seed";
import {
  BOOK_TYPES,
  catalogLabel,
} from "@/lib/catalogs/book-catalogs";
import type { Messages } from "@/lib/i18n";

/** Prefer seeded Book Type titles; fall back to catalog / legacy i18n. */
export function workKindLabel(kind: string, messages: Messages): string {
  const code = LEGACY_WORK_KIND_TO_CODE[kind] ?? kind;
  const seed = BOOK_TYPE_SEEDS.find((s) => s.BookTypeCode === code);
  if (seed) return seed.BookTypeTitle;

  const fromCatalog = catalogLabel(BOOK_TYPES, kind, "fa");
  if (fromCatalog && fromCatalog !== kind) return fromCatalog;

  const legacy: Record<string, string> = {
    novel: messages.workKindNovel,
    poetry: messages.workKindPoetry,
    play: messages.workKindPlay,
    screenplay: messages.workKindScreenplay,
    essay: messages.workKindEssay,
    other: messages.workKindOther,
  };
  return legacy[kind] ?? messages.workKindOther;
}
