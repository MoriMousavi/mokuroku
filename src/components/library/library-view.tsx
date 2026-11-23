import type { Messages } from "@/lib/i18n";
import { LibraryHeader } from "@/components/library/library-header";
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
  messages,
}: {
  libraryID: string;
  name: string;
  accessLevel: string;
  isDefault?: boolean;
  schemes: SchemePanelScheme[];
  activeSchemeID: string;
  shelves: SchemePanelShelf[];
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

      <SchemePanel
        libraryID={libraryID}
        schemes={schemes}
        initialSchemeID={activeSchemeID}
        initialShelves={shelves}
        messages={messages}
      />

      <section className="reading-void" aria-label={messages.libraryEmptyTitle}>
        <div className="reading-void__mark" aria-hidden />
        <p className="reading-void__title">{messages.libraryEmptyTitle}</p>
        <p className="reading-void__body">{messages.libraryEmptyBody}</p>
      </section>
    </div>
  );
}
