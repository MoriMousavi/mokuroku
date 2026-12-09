"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

export const OPEN_BOOK_EVENT = "mokuroku:open-book";

export type OpenBookDetail = {
  bookID: string;
  /** Open directly in edit mode. */
  edit?: boolean;
  /** Which accordion section to leave open in edit mode. */
  focus?: "reading" | "acquisition" | "main";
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

/** Tappable book title that opens the book sheet wherever it appears. */
export function BookLink({
  bookID,
  children,
  className,
}: {
  bookID: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={cn("book-link", className)}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openBook(bookID);
      }}
    >
      {children}
    </button>
  );
}

export function authorHref(name: string): string {
  return `/people?q=${encodeURIComponent(name.trim())}`;
}

/** Each comma-separated name links to that person's page. */
export function AuthorLinks({
  names,
  className,
}: {
  names: string;
  className?: string;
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
          <Link
            href={authorHref(name)}
            className="author-link"
            onClick={(e) => e.stopPropagation()}
          >
            {name}
          </Link>
        </span>
      ))}
    </span>
  );
}
