"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { CoverThumbnailImage } from "@/components/ui/cover-thumbnail";
import {
  AuthorLinks,
  BookLink,
  PublisherLinks,
} from "@/components/library/book-links";
import { CheckFilter } from "@/components/ui/check-filter";
import { ChoiceSegment } from "@/components/ui/choice-segment";
import { Input } from "@/components/ui/input";
import {
  coverInkClass,
  getCoverColor,
  hashCoverTone,
} from "@/lib/catalogs/cover-colors";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type CatalogItem = {
  BookID: string;
  Title: string;
  Author: string;
  Publisher?: string;
  Translator?: string;
  ReadingStatus: string;
  QueuePriority: number | null;
  CoverPath?: string | null;
  CoverColor?: string | null;
};

type CatalogSort = "arrangement" | "title" | "author";
type SortDir = "asc" | "desc";

function statusLabel(status: string, messages: Messages) {
  if (status === "read") return messages.readingStatusRead;
  if (status === "reading") return messages.readingStatusReading;
  if (status === "abandoned") return messages.readingStatusAbandoned;
  if (status === "paused") return messages.readingStatusPaused;
  return messages.readingStatusUnread;
}

export function BookCatalog({
  initialItems,
  messages,
}: {
  libraryID: string;
  initialItems: CatalogItem[];
  messages: Messages;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [busyID, setBusyID] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statuses, setStatuses] = useState<string[]>([]);
  const [sort, setSort] = useState<CatalogSort>("arrangement");
  const [dir, setDir] = useState<SortDir>("asc");

  async function patch(bookID: string, body: Record<string, unknown>) {
    setBusyID(bookID);
    try {
      const res = await fetch(`/api/books/${bookID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        book?: {
          BookID: string;
          ReadingStatus: string;
          QueuePriority: number | null;
        };
      };
      if (!data.book) return;
      setItems((prev) =>
        prev.map((b) =>
          b.BookID === bookID
            ? {
                ...b,
                ReadingStatus: data.book!.ReadingStatus,
                QueuePriority: data.book!.QueuePriority,
              }
            : b,
        ),
      );
      if (body.queue !== undefined) router.refresh();
    } finally {
      setBusyID(null);
    }
  }

  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("fa");
    const next = items.filter((book) => {
      if (statuses.length > 0 && !statuses.includes(book.ReadingStatus)) {
        return false;
      }
      if (!q) return true;
      const blob =
        `${book.Title} ${book.Author} ${book.Publisher ?? ""} ${book.Translator ?? ""}`.toLocaleLowerCase(
          "fa",
        );
      return blob.includes(q);
    });
    const signed = dir === "desc" ? -1 : 1;
    if (sort === "arrangement") {
      return dir === "desc" ? [...next].reverse() : next;
    }
    return [...next].sort((a, b) => {
      const left = sort === "author" ? a.Author : a.Title;
      const right = sort === "author" ? b.Author : b.Title;
      const byField = left.localeCompare(right, "fa") * signed;
      if (byField !== 0) return byField;
      return a.Title.localeCompare(b.Title, "fa") * signed;
    });
  }, [items, query, statuses, sort, dir]);

  if (items.length === 0) {
    return (
      <section className="book-catalog" aria-label={messages.catalogTitle}>
        <div className="reading-void">
          <div className="reading-void__mark" aria-hidden />
          <p className="reading-void__title">{messages.libraryEmptyTitle}</p>
          <p className="reading-void__body">{messages.libraryEmptyBody}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="book-catalog" aria-label={messages.catalogTitle}>
      <div className="book-catalog__head">
        <h2 className="book-catalog__title">{messages.catalogTitle}</h2>
        <BookCountBadge count={shown.length} label={messages.shelfBookCount} />
      </div>

      <div className="library-filters book-catalog__filters">
        <Input
          className="library-filters__search"
          value={query}
          placeholder={messages.bookFilterQuery}
          aria-label={messages.bookFilterQuery}
          onChange={(e) => setQuery(e.target.value)}
        />
        <CheckFilter
          label={messages.bookReadingStatus}
          options={[
            { id: "unread", label: messages.readingStatusUnread },
            { id: "reading", label: messages.readingStatusReading },
            { id: "read", label: messages.readingStatusRead },
            { id: "paused", label: messages.readingStatusPaused },
            { id: "abandoned", label: messages.readingStatusAbandoned },
          ]}
          selected={statuses}
          onChange={setStatuses}
        />
        <ChoiceSegment
          value={sort}
          ariaLabel={messages.personSortLabel}
          options={[
            { value: "arrangement", label: messages.bookSortShelf },
            { value: "title", label: messages.bookSortTitle },
            { value: "author", label: messages.bookSortAuthor },
          ]}
          onChange={(next) => setSort(next as CatalogSort)}
        />
        <ChoiceSegment
          value={dir}
          ariaLabel={messages.bookSortDirection}
          options={[
            { value: "asc", label: messages.bookSortAsc },
            { value: "desc", label: messages.bookSortDesc },
          ]}
          onChange={(next) => setDir(next as SortDir)}
        />
      </div>

      {shown.length === 0 ? (
        <p className="explore-empty">{messages.bookFilterEmpty}</p>
      ) : (
        <ul className="book-grid">
          {shown.map((book) => {
            const inQueue = book.QueuePriority !== null;
            const busy = busyID === book.BookID;
            const coverUrl = book.CoverPath
              ? `/api/covers/${book.CoverPath}`
              : null;
            const palette = getCoverColor(book.CoverColor);
            const tone = palette
              ? {
                  className: `cover-swatch-${palette.id}`,
                  luminance: palette.luminance,
                }
              : hashCoverTone(book.Title);
            return (
              <li key={book.BookID} className="book-spine">
                <div
                  className={cn(
                    "book-cover",
                    !coverUrl && tone.className,
                    !coverUrl && coverInkClass(tone.luminance),
                    coverUrl && "has-photo",
                  )}
                  style={
                    coverUrl
                      ? undefined
                      : palette
                        ? { backgroundColor: palette.hex }
                        : undefined
                  }
                  aria-hidden
                >
                  {coverUrl ? (
                    <CoverThumbnailImage path={book.CoverPath!} alt="" />
                  ) : (
                    <span className="book-cover__mark" />
                  )}
                </div>
                <div className="book-spine__body">
                  <p className="book-spine__title">
                    <BookLink bookID={book.BookID}>{book.Title}</BookLink>
                  </p>
                  <p className="book-spine__author">
                    <AuthorLinks names={book.Author} />
                  </p>
                  {book.Publisher ? (
                    <p className="book-spine__author">
                      <PublisherLinks names={book.Publisher} />
                    </p>
                  ) : null}
                  {book.Translator ? (
                    <p className="book-spine__author">
                      <AuthorLinks names={book.Translator} />
                    </p>
                  ) : null}
                  <div className="book-spine__meta">
                    <span
                      className={cn(
                        "reading-status",
                        book.ReadingStatus === "read" && "is-read",
                        book.ReadingStatus === "reading" && "is-reading",
                      )}
                    >
                      {statusLabel(book.ReadingStatus, messages)}
                    </span>
                  </div>
                  <div className="book-spine__actions">
                    <ChoiceSegment
                      value={
                        book.ReadingStatus === "reading" ||
                        book.ReadingStatus === "read"
                          ? book.ReadingStatus
                          : "unread"
                      }
                      disabled={busy}
                      ariaLabel={messages.bookReadingStatus}
                      options={[
                        { value: "unread", label: messages.readingStatusUnread },
                        {
                          value: "reading",
                          label: messages.readingStatusReading,
                        },
                        { value: "read", label: messages.readingStatusRead },
                      ]}
                      onChange={(readingStatus) =>
                        void patch(book.BookID, { readingStatus })
                      }
                    />
                    <button
                      type="button"
                      className="shelf-board__action"
                      disabled={busy}
                      onClick={() =>
                        void patch(book.BookID, {
                          queue: inQueue ? "remove" : "add",
                        })
                      }
                    >
                      {inQueue
                        ? messages.readingRemoveFromQueue
                        : messages.readingAddToQueue}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
