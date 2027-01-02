"use client";

import Link from "next/link";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { openBook } from "@/components/library/book-links";
import {
  ShelfBooks,
  type ShelfBookVisual,
} from "@/components/library/shelf-books";
import type { Messages } from "@/lib/i18n";
import type { ReadingYearShelf } from "@/lib/reading-stats";
import { toPersianDigits } from "@/lib/persian-digits";

function formatYear(year: number, locale: "fa" | "en") {
  return locale === "fa" ? toPersianDigits(year) : String(year);
}

export function ReadingYearShelves({
  shelves,
  messages,
  locale = "fa",
  focusYear,
  highlightYear,
}: {
  shelves: ReadingYearShelf[];
  messages: Messages;
  locale?: "fa" | "en";
  focusYear?: number;
  /** When set, only render that year (detail page). */
  highlightYear?: number;
}) {
  const visible =
    highlightYear != null
      ? shelves.filter((s) => s.Year === highlightYear)
      : shelves;

  if (visible.length === 0) {
    return (
      <p className="reading-year__empty reading-year__empty--soft">
        {messages.readingYearNoYearShelves}
      </p>
    );
  }

  return (
    <div className="reading-year-shelves shelf-rail" dir="rtl">
      {visible.map((shelf) => {
        const shelfID = `year-${shelf.Year}`;
        const isFocus = shelf.Year === focusYear;
        const yearLabel = formatYear(shelf.Year, locale);
        const books = shelf.Books as ShelfBookVisual[];
        return (
          <article
            key={shelf.Year}
            id={`year-${shelf.Year}`}
            className={
              isFocus
                ? "shelf-board reading-year-shelf is-focus"
                : "shelf-board reading-year-shelf"
            }
            data-shelf-board={shelfID}
          >
            <div className="shelf-board__ledge" aria-hidden />
            <div className="shelf-board__row">
              <div className="shelf-board__main">
                <div className="shelf-board__title-row">
                  <h3 className="shelf-board__name">
                    <Link
                      href={`/reading/stats/${shelf.Year}`}
                      className="reading-year-shelf__link"
                    >
                      {messages.readingYearShelfTitle.replace(
                        "{year}",
                        yearLabel,
                      )}
                    </Link>
                  </h3>
                  <BookCountBadge
                    count={shelf.Count}
                    label={messages.shelfBookCount}
                  />
                </div>
              </div>
            </div>
            <div className="shelf-board__books">
              <ShelfBooks
                books={books}
                shelfID={shelfID}
                viewMode="spine"
                messages={messages}
                onSelectBook={(bookID) => openBook(bookID)}
              />
            </div>
          </article>
        );
      })}
    </div>
  );
}
