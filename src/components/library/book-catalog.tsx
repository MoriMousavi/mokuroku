"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookCountBadge } from "@/components/library/book-count-badge";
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
  ReadingStatus: string;
  QueuePriority: number | null;
  CoverPath?: string | null;
  CoverColor?: string | null;
};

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
        <BookCountBadge count={items.length} label={messages.shelfBookCount} />
      </div>

      <ul className="book-grid">
        {items.map((book) => {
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
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={coverUrl} alt="" />
                ) : (
                  <span className="book-cover__mark" />
                )}
              </div>
              <div className="book-spine__body">
                <p className="book-spine__title">{book.Title}</p>
                <p className="book-spine__author">{book.Author}</p>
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
                  <select
                    className="reading-status-select"
                    value={book.ReadingStatus}
                    disabled={busy}
                    aria-label={messages.readingStatusUnread}
                    onChange={(e) =>
                      void patch(book.BookID, {
                        readingStatus: e.target.value,
                      })
                    }
                  >
                    <option value="unread">
                      {messages.readingStatusUnread}
                    </option>
                    <option value="reading">
                      {messages.readingStatusReading}
                    </option>
                    <option value="read">{messages.readingStatusRead}</option>
                  </select>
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
    </section>
  );
}
