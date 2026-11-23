import { brand } from "@/lib/brand";
import { accessLevelLabelFa } from "@/lib/libraries";
import type { Messages } from "@/lib/i18n";

export function LibraryView({
  name,
  accessLevel,
  isDefault,
  shelfNames,
  messages,
  ownerLabel,
}: {
  name: string;
  accessLevel: string;
  isDefault: boolean;
  shelfNames: string[];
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

      {shelfNames.length > 0 ? (
        <section className="library-shelves" aria-label={messages.shelvesLabel}>
          <p className="library-shelves__label">{messages.shelvesLabel}</p>
          <ul className="library-shelves__list">
            {shelfNames.map((shelf) => (
              <li key={shelf} className="library-shelves__item">
                {shelf}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="library-surface">
        <div className="library-empty">
          <div className="library-empty__mark" aria-hidden />
          <h2 className="library-empty__title">{messages.libraryEmptyTitle}</h2>
          <p className="library-empty__body">{messages.libraryEmptyBody}</p>
          <p className="library-empty__hint">{messages.homePlaceholder}</p>
        </div>
      </section>
    </>
  );
}
