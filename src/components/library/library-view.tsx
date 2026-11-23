import { accessLevelLabelFa } from "@/lib/libraries";
import type { Messages } from "@/lib/i18n";
import {
  SchemePanel,
  type SchemePanelScheme,
  type SchemePanelShelf,
} from "@/components/library/scheme-panel";

export function LibraryView({
  libraryID,
  name,
  accessLevel,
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
  ownerLabel?: string;
}) {
  return (
    <div className="library-stage">
      <header className="library-hero">
        <div className="library-hero__row">
          <h1 className="library-hero__title">{name}</h1>
          <span className="privacy-chip">{accessLevelLabelFa(accessLevel)}</span>
        </div>
      </header>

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
