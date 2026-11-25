import {
  BOOK_TYPES,
  catalogLabel,
} from "@/lib/catalogs/book-catalogs";
import type { Messages } from "@/lib/i18n";

/** Prefer catalog labels; fall back to legacy i18n keys when present. */
export function workKindLabel(kind: string, messages: Messages): string {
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
