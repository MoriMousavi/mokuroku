import type { Messages } from "@/lib/i18n";
import type { ShelfSchemeKind } from "@/lib/db/schema";

export function schemeKindLabel(
  kind: string,
  messages: Messages,
): string {
  switch (kind as ShelfSchemeKind) {
    case "publication_date":
      return messages.kindPublicationDate;
    case "subject_genre":
      return messages.kindSubjectGenre;
    case "author":
    case "author_auto":
      return messages.kindAuthor;
    case "publisher_auto":
      return messages.kindPublisher;
    case "book_group_type":
      return messages.kindBookGroupType;
    case "color_appearance":
      return messages.kindColorAppearance;
    default:
      return messages.kindCustom;
  }
}
