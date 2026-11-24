"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";
import { toPersianDigits } from "@/lib/persian-digits";

type LibraryCard = {
  LibraryID: string;
  Name: string;
  OwnerDisplayName: string;
  OwnerReputation: number;
  BookCount: number;
};

type PublicBook = {
  BookID: string;
  Title: string;
  Author: string;
  CoverPath: string | null;
  PlotSummary: string;
};

export function PublicLibraryDetail({
  library,
  books,
  messages,
}: {
  library: LibraryCard;
  books: PublicBook[];
  messages: Messages;
}) {
  const [activeBook, setActiveBook] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function requestBorrow(bookID: string) {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const res = await fetch("/api/lending", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookID,
          message: message.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        if (data.error === "own_book") setError(messages.exploreBorrowOwn);
        else if (data.error === "already_open")
          setError(messages.exploreBorrowOpen);
        else setError(messages.exploreBorrowError);
        return;
      }
      setNote(messages.exploreBorrowSuccess);
      setMessage("");
      setActiveBook(null);
    } catch {
      setError(messages.exploreBorrowError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tool-panel explore-library-detail">
      <p className="explore-library-detail__meta">
        {library.OwnerDisplayName} · {messages.exploreOwnerRep}{" "}
        {toPersianDigits(String(library.OwnerReputation))} ·{" "}
        {toPersianDigits(String(library.BookCount))}{" "}
        {messages.exploreBookCount}
      </p>

      {error ? <p className="scheme-error">{error}</p> : null}
      {note ? <p className="book-sheet__inline-ok">{note}</p> : null}

      <ul className="explore-book-grid">
        {books.map((book) => (
          <li key={book.BookID}>
            <article className="explore-card explore-card--book">
              <p className="explore-card__title">{book.Title}</p>
              {book.Author ? (
                <p className="explore-card__meta">{book.Author}</p>
              ) : null}
              {book.PlotSummary.trim() ? (
                <p className="explore-card__plot">{book.PlotSummary}</p>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  setActiveBook((id) => (id === book.BookID ? null : book.BookID))
                }
              >
                {messages.exploreBorrowRequest}
              </Button>
              {activeBook === book.BookID ? (
                <div className="explore-borrow-form">
                  <Label htmlFor={`borrow-msg-${book.BookID}`}>
                    {messages.exploreBorrowMessage}
                  </Label>
                  <Input
                    id={`borrow-msg-${book.BookID}`}
                    value={message}
                    maxLength={500}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => void requestBorrow(book.BookID)}
                  >
                    {busy ? messages.exploreBorrowSending : messages.exploreBorrowSubmit}
                  </Button>
                </div>
              ) : null}
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}