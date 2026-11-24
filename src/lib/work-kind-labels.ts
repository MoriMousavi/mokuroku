import type { BookWorkKind } from "@/lib/db/schema";
import type { Messages } from "@/lib/i18n";

export function workKindLabel(kind: string, messages: Messages): string {
  const map: Record<BookWorkKind, string> = {
    novel: messages.workKindNovel,
    poetry: messages.workKindPoetry,
    play: messages.workKindPlay,
    screenplay: messages.workKindScreenplay,
    essay: messages.workKindEssay,
    other: messages.workKindOther,
  };
  if (kind in map) return map[kind as BookWorkKind];
  return messages.workKindOther;
}