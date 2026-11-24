"use client";

import { useEffect, useId, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type BookDetailView = {
  BookID: string;
  LibraryID: string;
  Title: string;
  Author: string;
  Publisher: string;
  Translator: string;
  ISBN: string;
  PublishYear: string;
  Language: string;
  EditionNote: string;
  Description: string;
  CoverPath: string | null;
  EnrichmentSource: string;
  ShelfID: string | null;
  ShelfName: string | null;
  ReadingStatus: string;
  QueuePriority: number | null;
};

function statusLabel(status: string, messages: Messages) {
  if (status === "read") return messages.readingStatusRead;
  if (status === "reading") return messages.readingStatusReading;
  return messages.readingStatusUnread;
}

function coverTone(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  const tones = [
    "tone-a",
    "tone-b",
    "tone-c",
    "tone-d",
    "tone-e",
    "tone-f",
  ] as const;
  return tones[Math.abs(hash) % tones.length];
}

function Field({ label, value }: { label: string; value: string }) {
  if (!value.trim()) return null;
  return (
    <div className="book-sheet__field">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function BookDetailSheet({
  bookID,
  messages,
  onClose,
}: {
  bookID: string;
  messages: Messages;
  onClose: () => void;
}) {
  const titleId = useId();
  const [book, setBook] = useState<BookDetailView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const res = await fetch(`/api/books/${encodeURIComponent(bookID)}`);
        const data = (await res.json()) as {
          book?: BookDetailView;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.book) {
          setError(messages.bookDetailError);
          setLoading(false);
          return;
        }
        setBook(data.book);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setError(messages.bookDetailError);
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [bookID, messages.bookDetailError]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const coverUrl = book?.CoverPath ? `/api/covers/${book.CoverPath}` : null;
  const publisherLine = [book?.Publisher, book?.PublishYear]
    .filter((v) => v && v.trim())
    .join(" · ");

  const hasMore =
    !!book &&
    !!(
      book.ISBN ||
      book.Language ||
      book.EditionNote ||
      book.Description ||
      book.EnrichmentSource ||
      book.QueuePriority !== null
    );

  return (
    <div className="book-sheet" role="presentation">
      <button
        type="button"
        className="book-sheet__backdrop"
        aria-label={messages.bookDetailClose}
        onClick={onClose}
      />
      <div
        className="book-sheet__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="book-sheet__head">
          <p className="book-sheet__kicker">{messages.bookDetailTitle}</p>
          <button
            type="button"
            className="scheme-icon-btn"
            aria-label={messages.bookDetailClose}
            onClick={onClose}
          >
            <X size={18} strokeWidth={2} />
          </button>
        </header>

        {loading ? (
          <p className="book-sheet__status">{messages.bookDetailLoading}</p>
        ) : error || !book ? (
          <p className="book-sheet__status is-error">
            {error ?? messages.bookDetailError}
          </p>
        ) : (
          <div className="book-sheet__body">
            <div className="book-sheet__hero">
              <div
                className={cn(
                  "book-sheet__cover",
                  !coverUrl && coverTone(book.Title),
                )}
              >
                {coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={coverUrl} alt="" />
                ) : (
                  <span aria-hidden>{book.Title.slice(0, 1)}</span>
                )}
              </div>
              <div className="book-sheet__hero-text">
                <h2 id={titleId} className="book-sheet__title">
                  {book.Title}
                </h2>
                {book.Author ? (
                  <p className="book-sheet__author">{book.Author}</p>
                ) : null}
                <p className="book-sheet__status-pill">
                  {statusLabel(book.ReadingStatus, messages)}
                </p>
              </div>
            </div>

            <dl className="book-sheet__essentials">
              <Field label={messages.bookTranslator} value={book.Translator} />
              <Field
                label={messages.bookShelf}
                value={book.ShelfName?.trim() || messages.bookShelfNone}
              />
              <Field
                label={`${messages.bookPublisher} / ${messages.bookYear}`}
                value={publisherLine}
              />
            </dl>

            {hasMore ? (
              <div className="book-sheet__more">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="book-sheet__more-btn"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((v) => !v)}
                >
                  {expanded
                    ? messages.bookDetailShowLess
                    : messages.bookDetailShowMore}
                </Button>

                {expanded ? (
                  <dl className="book-sheet__extras">
                    <Field label={messages.bookIsbn} value={book.ISBN} />
                    <Field label={messages.bookLanguage} value={book.Language} />
                    <Field
                      label={messages.bookEdition}
                      value={book.EditionNote}
                    />
                    <Field
                      label={messages.bookDetailInQueue}
                      value={
                        book.QueuePriority !== null
                          ? messages.bookDetailQueuedYes
                          : ""
                      }
                    />
                    <Field
                      label={messages.bookLookupSource}
                      value={book.EnrichmentSource}
                    />
                    {book.Description.trim() ? (
                      <div className="book-sheet__field book-sheet__field--block">
                        <dt>{messages.bookDescription}</dt>
                        <dd>{book.Description}</dd>
                      </div>
                    ) : null}
                  </dl>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
