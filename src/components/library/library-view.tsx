import { brand } from "@/lib/brand";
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
  isDefault,
  schemes,
  activeSchemeID,
  shelves,
  messages,
  ownerLabel,
}: {
  libraryID: string;
  name: string;
  accessLevel: string;
  isDefault: boolean;
  schemes: SchemePanelScheme[];
  activeSchemeID: string;
  shelves: SchemePanelShelf[];
  messages: Messages;
  ownerLabel?: string;
}) {
  return (
    <>
      <section className="library-hero">
        <p className="library-hero__kicker">{brand.APP_NAME}</p>
        <h1 className="library-hero__title">{name}</h1>
        <p className="library-hero__meta">
          {accessLevelLabelFa(accessLevel)}
          {isDefault ? ` · ${messages.defaultBadge}` : ""}
          {ownerLabel ? ` · ${ownerLabel}` : ""}
        </p>
      </section>

      <SchemePanel
        libraryID={libraryID}
        schemes={schemes}
        initialSchemeID={activeSchemeID}
        initialShelves={shelves}
        messages={messages}
      />

      <section className="library-surface">
        <div className="library-empty">
          <div className="library-empty__mark" aria-hidden />
          <h2 className="library-empty__title">{messages.libraryEmptyTitle}</h2>
          <p className="library-empty__body">{messages.libraryEmptyBody}</p>
        </div>
      </section>
    </>
  );
}
