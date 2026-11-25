"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PERSON_KINDS, type PersonKind } from "@/lib/db/schema";
import type { Messages } from "@/lib/i18n";

type PersonRow = {
  PersonID: string;
  Name: string;
  PersonKind: string;
  Notes: string;
};

type PersonBook = { BookID: string; Title: string; Author: string };

function PersonRowItem({
  person,
  messages,
}: {
  person: PersonRow;
  messages: Messages;
}) {
  const [open, setOpen] = useState(false);
  const [books, setBooks] = useState<PersonBook[] | null>(null);
  const [loading, setLoading] = useState(false);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && books === null) {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/people/${encodeURIComponent(person.PersonID)}/books`,
        );
        const data = (await res.json()) as { books?: PersonBook[] };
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
        <strong>{person.Name}</strong>
        <span className="people-list__kind">
          {personKindLabel(person.PersonKind, messages)}
        </span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {person.Notes.trim() ? (
        <span className="people-list__notes">{person.Notes}</span>
      ) : null}
      {open ? (
        <div className="people-list__books">
          {loading ? (
            <p className="people-list__books-status">
              {messages.personBooksLoading}
            </p>
          ) : books && books.length === 0 ? (
            <p className="people-list__books-status">
              {messages.personBooksEmpty}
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

function personKindLabel(kind: string, messages: Messages) {
  if (kind === "poet") return messages.personKindPoet;
  if (kind === "translator") return messages.personKindTranslator;
  if (kind === "other") return messages.personKindOther;
  return messages.personKindAuthor;
}

export function PeoplePanel({ messages }: { messages: Messages }) {
  const [kind, setKind] = useState<"" | PersonKind>("");
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [name, setName] = useState("");
  const [newKind, setNewKind] = useState<PersonKind>("author");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (kind) params.set("kind", kind);
    if (query.trim()) params.set("q", query.trim());
    const res = await fetch(`/api/people?${params.toString()}`);
    const data = (await res.json()) as { people?: PersonRow[] };
    if (res.ok) setPeople(data.people ?? []);
  }, [kind, query]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/people", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          personKind: newKind,
          notes: notes.trim() || undefined,
        }),
      });
      if (!res.ok) {
        setError(messages.personCreateError);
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
      <div className="people-filters">
        <Input
          value={query}
          placeholder={messages.searchPlaceholder}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={messages.searchPlaceholder}
        />
        <select
          className="scheme-select"
          value={kind}
          onChange={(e) => setKind(e.target.value as "" | PersonKind)}
        >
          <option value="">{messages.personFilterAll}</option>
          {PERSON_KINDS.map((k) => (
            <option key={k} value={k}>
              {personKindLabel(k, messages)}
            </option>
          ))}
        </select>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()}>
          {messages.searchOpen}
        </Button>
      </div>

      <div className="settings-card people-create">
        <h2 className="settings-card__title">{messages.personCreate}</h2>
        <div className="people-create__grid">
          <div>
            <Label htmlFor="person-name">{messages.personName}</Label>
            <Input
              id="person-name"
              value={name}
              maxLength={300}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="person-kind">{messages.personKind}</Label>
            <select
              id="person-kind"
              className="scheme-select"
              value={newKind}
              onChange={(e) => setNewKind(e.target.value as PersonKind)}
            >
              {PERSON_KINDS.map((k) => (
                <option key={k} value={k}>
                  {personKindLabel(k, messages)}
                </option>
              ))}
            </select>
          </div>
          <div className="people-create__wide">
            <Label htmlFor="person-notes">{messages.personNotes}</Label>
            <Input
              id="person-notes"
              value={notes}
              maxLength={2000}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>
        {error ? <p className="settings-card__error">{error}</p> : null}
        <div className="settings-card__actions">
          <Button type="button" disabled={busy} onClick={() => void create()}>
            {busy ? messages.personCreating : messages.personCreate}
          </Button>
        </div>
      </div>

      {people.length === 0 ? (
        <p className="explore-empty">{messages.personEmpty}</p>
      ) : (
        <ul className="people-list">
          {people.map((p) => (
            <PersonRowItem key={p.PersonID} person={p} messages={messages} />
          ))}
        </ul>
      )}
    </div>
  );
}