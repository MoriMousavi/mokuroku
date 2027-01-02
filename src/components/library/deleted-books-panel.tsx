"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/lib/i18n";

type DeletedBook = {
  BookID: string;
  Title: string;
  Author: string;
  LibraryName: string;
};

export function DeletedBooksPanel({ messages }: { messages: Messages }) {
  const [books, setBooks] = useState<DeletedBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingID, setPendingID] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/books/deleted");
      const data = (await res.json()) as { books?: DeletedBook[] };
      if (!res.ok) {
        setError(messages.bookDeleteError);
        return;
      }
      setBooks(data.books ?? []);
    } catch {
      setError(messages.bookDeleteError);
    } finally {
      setLoading(false);
    }
  }, [messages.bookDeleteError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function purge(bookID: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${bookID}/purge`, { method: "DELETE" });
      if (!res.ok) {
        setError(messages.bookDeleteError);
        return;
      }
      setBooks((prev) => prev.filter((book) => book.BookID !== bookID));
      setPendingID(null);
    } catch {
      setError(messages.bookDeleteError);
    } finally {
      setBusy(false);
    }
  }

  const pending = books.find((book) => book.BookID === pendingID) ?? null;

  return (
    <section className="deleted-books" dir="rtl">
      <p className="deleted-books__hint">{messages.deletedBooksHint}</p>
      {error ? <p className="book-sheet__status is-error">{error}</p> : null}
      {loading ? (
        <p className="book-sheet__status">{messages.bookDetailLoading}</p>
      ) : books.length === 0 ? (
        <p className="explore-empty">{messages.deletedBooksEmpty}</p>
      ) : (
        <ul className="deleted-books__list">
          {books.map((book) => (
            <li key={book.BookID} className="deleted-books__row">
              <div>
                <p className="deleted-books__title">{book.Title}</p>
                <p className="deleted-books__meta">
                  {[book.Author, book.LibraryName].filter(Boolean).join(" · ")}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setPendingID(book.BookID)}
              >
                {messages.bookDelete}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {pending ? (
        <div
          className="book-sheet__confirm deleted-books__dialog"
          role="alertdialog"
          aria-labelledby="deleted-book-ask"
        >
          <p id="deleted-book-ask">{messages.bookDeleteAsk}</p>
          <p>{messages.bookDeleteRemovesInfo}</p>
          <p>{messages.bookDeletePurgeHint}</p>
          <div className="book-sheet__confirm-actions">
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void purge(pending.BookID)}
            >
              {messages.bookDelete}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => setPendingID(null)}
            >
              {messages.bookDeleteCancel}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
