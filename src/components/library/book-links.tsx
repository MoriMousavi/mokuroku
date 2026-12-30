"use client";

import { cn } from "@/lib/utils";

export const OPEN_BOOK_EVENT = "mokuroku:open-book";
export const OPEN_PERSON_EVENT = "mokuroku:open-person";
export const OPEN_PUBLISHER_EVENT = "mokuroku:open-publisher";

export type OpenBookDetail = {
  bookID: string;
  /** Open directly in edit mode. */
  edit?: boolean;
  /** Which accordion section to leave open in edit mode. */
  focus?: "reading" | "acquisition" | "main";
};

export type OpenPersonDetail = {
  personID?: string;
  name?: string;
};

export type OpenPublisherDetail = {
  publisherID?: string;
  name?: string;
};

export function openBook(
  bookID: string,
  opts?: Omit<OpenBookDetail, "bookID">,
) {
  window.dispatchEvent(
    new CustomEvent<OpenBookDetail>(OPEN_BOOK_EVENT, {
      detail: { bookID, ...opts },
    }),
  );
}

export function openPerson(detail: OpenPersonDetail) {
  window.dispatchEvent(
    new CustomEvent<OpenPersonDetail>(OPEN_PERSON_EVENT, { detail }),
  );
}

export function openPublisher(detail: OpenPublisherDetail) {
  window.dispatchEvent(
    new CustomEvent<OpenPublisherDetail>(OPEN_PUBLISHER_EVENT, { detail }),
  );
}

/** Tappable book title that opens the book sheet wherever it appears. */
export function BookLink({
  bookID,
  children,
  className,
  edit = false,
}: {
  bookID: string;
  children: React.ReactNode;
  className?: string;
  /** Open the record in edit mode. Title clicks open the read view. */
  edit?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn("book-link", className)}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openBook(bookID, { edit });
      }}
    >
      {children}
    </button>
  );
}

export function authorHref(name: string): string {
  return `/people?q=${encodeURIComponent(name.trim())}&edit=1`;
}

export function publisherHref(name: string): string {
  return `/publishers?q=${encodeURIComponent(name.trim())}&edit=1`;
}

function NameLinks({
  names,
  className,
  onName,
}: {
  names: string;
  className?: string;
  onName: (name: string) => void;
}) {
  const parts = names
    .split(/\s*[،,؛;]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  return (
    <span className={cn("author-links", className)}>
      {parts.map((name, i) => (
        <span key={`${name}-${i}`}>
          {i > 0 ? "، " : null}
          <button
            type="button"
            className="author-link"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onName(name);
            }}
          >
            {name}
          </button>
        </span>
      ))}
    </span>
  );
}

export function PublisherLinks({
  names,
  className,
}: {
  names: string;
  className?: string;
}) {
  return (
    <NameLinks
      names={names}
      className={className}
      onName={(name) => openPublisher({ name })}
    />
  );
}

/** Each comma-separated name opens that person's details. */
export function AuthorLinks({
  names,
  className,
}: {
  names: string;
  className?: string;
}) {
  return (
    <NameLinks
      names={names}
      className={className}
      onName={(name) => openPerson({ name })}
    />
  );
}
