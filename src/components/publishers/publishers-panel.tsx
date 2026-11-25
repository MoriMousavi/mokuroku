"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";

type PublisherRow = {
  PublisherID: string;
  Name: string;
  Notes: string;
};

type PublisherBook = { BookID: string; Title: string; Author: string };

function PublisherRowItem({
  publisher,
  messages,
}: {
  publisher: PublisherRow;
  messages: Messages;
}) {
  const [open, setOpen] = useState(false);
  const [books, setBooks] = useState<PublisherBook[] | null>(null);
  const [loading, setLoading] = useState(false);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && books === null) {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/publishers/${encodeURIComponent(publisher.PublisherID)}/books`,
        );
        const data = (await res.json()) as { books?: PublisherBook[] };
        if (res.ok) setBooks(data.books ?? []);
      } finally {
        setLoading(false);
      }
    }
  }

  return (
    <li className="people-list__item people-list__item--expandable">
      <button
        type="button"
        className="people-list__toggle"
        aria-expanded={open}
        onClick={() => void toggle()}
      >
        <strong>{publisher.Name}</strong>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {publisher.Notes.trim() ? (
        <span className="people-list__notes">{publisher.Notes}</span>
      ) : null}
      {open ? (
        <div className="people-list__books">
          {loading ? (
            <p className="people-list__books-status">
              {messages.publisherBooksLoading}
            </p>
          ) : books && books.length === 0 ? (
            <p className="people-list__books-status">
              {messages.publisherBooksEmpty}
            </p>
          ) : (
            <ul>
              {books?.map((b) => (
                <li key={b.BookID}>
                  <Link
                    href={`/?openBook=${encodeURIComponent(b.BookID)}`}
                    className="people-list__book-link"
                  >
                    {b.Title}
                    {b.Author.trim() ? ` — ${b.Author}` : ""}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </li>
  );
}

export function PublishersPanel({ messages }: { messages: Messages }) {
  const [publishers, setPublishers] = useState<PublisherRow[]>([]);
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/publishers");
    const data = (await res.json()) as { publishers?: PublisherRow[] };
    if (res.ok) setPublishers(data.publishers ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/publishers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          notes: notes.trim() || undefined,
        }),
      });
      if (!res.ok) {
        setError(messages.publisherCreateError);
        return;
      }
      setName("");
      setNotes("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tool-panel people-panel">
      <div className="settings-card people-create">
        <h2 className="settings-card__title">{messages.publisherCreate}</h2>
        <div className="people-create__grid">
          <div>
            <Label htmlFor="pub-name">{messages.publisherName}</Label>
            <Input
              id="pub-name"
              value={name}
              maxLength={300}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="people-create__wide">
            <Label htmlFor="pub-notes">{messages.publisherNotes}</Label>
            <Input
              id="pub-notes"
              value={notes}
              maxLength={2000}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>
        {error ? <p className="settings-card__error">{error}</p> : null}
        <div className="settings-card__actions">
          <Button type="button" disabled={busy} onClick={() => void create()}>
            {busy ? messages.publisherCreating : messages.publisherCreate}
          </Button>
        </div>
      </div>

      {publishers.length === 0 ? (
        <p className="explore-empty">{messages.publisherEmpty}</p>
      ) : (
        <ul className="people-list">
          {publishers.map((p) => (
            <PublisherRowItem key={p.PublisherID} publisher={p} messages={messages} />
          ))}
        </ul>
      )}
    </div>
  );
}