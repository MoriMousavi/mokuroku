import type { Messages } from "@/lib/i18n";
import {
  BookCatalog,
  type CatalogItem,
} from "@/components/library/book-catalog";
import { LibraryHeader } from "@/components/library/library-header";
import {
  ReadingQueue,
  type QueueItem,
} from "@/components/library/reading-queue";
import {
  SchemePanel,
  type SchemePanelScheme,
  type SchemePanelShelf,
} from "@/components/library/scheme-panel";

export function LibraryView({
  libraryID,
  name,
  accessLevel,
  isDefault = false,
  schemes,
  activeSchemeID,
  shelves,
  queue,
  catalog,
  messages,
}: {
  libraryID: string;
  name: string;
  accessLevel: string;
  isDefault?: boolean;
  schemes: SchemePanelScheme[];
  activeSchemeID: string;
  shelves: SchemePanelShelf[];
  queue: QueueItem[];
  catalog: CatalogItem[];
  messages: Messages;
}) {
  return (
    <div className="library-stage">
      <LibraryHeader
        key={`${libraryID}:${name}`}
        libraryID={libraryID}
        name={name}
        accessLevel={accessLevel}
        isDefault={isDefault}
        messages={messages}
      />

      <ReadingQueue
        key={`queue-${libraryID}-${queue.map((q) => q.BookID).join(",")}`}
        libraryID={libraryID}
        initialItems={queue}
        messages={messages}
      />

      <BookCatalog
        libraryID={libraryID}
        initialItems={catalog}
        messages={messages}
      />

      <SchemePanel
        libraryID={libraryID}
        schemes={schemes}
        initialSchemeID={activeSchemeID}
        initialShelves={shelves}
        messages={messages}
      />
    </div>
  );
}
