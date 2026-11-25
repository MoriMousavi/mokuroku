"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Camera, ChevronDown, ChevronUp, Plus, Search } from "lucide-react";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PERSON_KINDS, type PersonKind } from "@/lib/db/schema";
import type { Messages } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type PersonRow = {
  PersonID: string;
  Name: string;
  NameFa?: string;
  NameEn?: string;
  NameOriginal?: string;
  PersonKind: string;
  Notes: string;
  PhotoPath?: string | null;
  BookCount?: number;
};

type PersonBook = { BookID: string; Title: string; Author: string };

function personKindLabel(kind: string, messages: Messages) {
  if (kind === "poet") return messages.personKindPoet;
  if (kind === "translator") return messages.personKindTranslator;
  if (kind === "other") return messages.personKindOther;
  return messages.personKindAuthor;
}

function PersonCard({
  person,
  messages,
  onUpdated,
}: {
  person: PersonRow;
  messages: Messages;
  onUpdated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [books, setBooks] = useState<PersonBook[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(person.NameFa || person.Name);
  const [nameEn, setNameEn] = useState(person.NameEn || "");
  const [nameOriginal, setNameOriginal] = useState(person.NameOriginal || "");
  const [kind, setKind] = useState(person.PersonKind as PersonKind);
  const [notes, setNotes] = useState(person.Notes);
  const [photoPath, setPhotoPath] = useState(person.PhotoPath ?? null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setName(person.NameFa || person.Name);
    setNameEn(person.NameEn || "");
    setNameOriginal(person.NameOriginal || "");
    setKind(person.PersonKind as PersonKind);
    setNotes(person.Notes);
    setPhotoPath(person.PhotoPath ?? null);
  }, [person]);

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

  async function save() {
    setBusy(true);
    try {
      const res = await fetch(`/api/people/${person.PersonID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          nameFa: name.trim(),
          nameEn: nameEn.trim(),
          nameOriginal: nameOriginal.trim(),
          personKind: kind,
          notes: notes.trim(),
        }),
      });
      if (!res.ok) return;
      setEditing(false);
      onUpdated();
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(file: File) {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(`/api/people/${person.PersonID}/photo`, {
        method: "POST",
        body,
      });
      const data = (await res.json()) as {
        photoPath?: string;
        person?: PersonRow;
      };
      if (res.ok && data.photoPath) {
        setPhotoPath(data.photoPath);
        onUpdated();
      }
    } finally {
      setUploading(false);
    }
  }

  const photoUrl = photoPath ? `/api/covers/${photoPath}` : null;
  const count = person.BookCount ?? 0;

  return (
    <article className="directory-card">
      <div className="directory-card__top">
        <label className="directory-card__avatar-wrap">
          <span
            className={cn(
              "directory-card__avatar",
              !photoUrl && "is-initial",
            )}
          >
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" />
            ) : (
              person.Name.slice(0, 1)
            )}
          </span>
          <span className="directory-card__avatar-action">
            <Camera size={14} strokeWidth={2} aria-hidden />
            <span>
              {uploading
                ? messages.personPhotoUploading
                : messages.personPhotoChange}
            </span>
          </span>
          <input
            type="file"
            accept="image/*"
            disabled={uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void uploadPhoto(file);
              e.target.value = "";
            }}
          />
        </label>

        <div className="directory-card__main">
          {editing ? (
            <div className="directory-card__edit">
              <Input
                value={name}
                maxLength={300}
                onChange={(e) => setName(e.target.value)}
                aria-label={messages.personNameFa}
                placeholder={messages.personNameFa}
              />
              <Input
                value={nameEn}
                maxLength={300}
                dir="ltr"
                onChange={(e) => setNameEn(e.target.value)}
                aria-label={messages.personNameEn}
                placeholder={messages.personNameEn}
              />
              <Input
                value={nameOriginal}
                maxLength={300}
                onChange={(e) => setNameOriginal(e.target.value)}
                aria-label={messages.personNameOriginal}
                placeholder={messages.personNameOriginal}
              />
              <select
                className="scheme-select"
                value={kind}
                onChange={(e) => setKind(e.target.value as PersonKind)}
              >
                {PERSON_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {personKindLabel(k, messages)}
                  </option>
                ))}
              </select>
              <Input
                value={notes}
                maxLength={2000}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={messages.personNotes}
              />
              <div className="directory-card__edit-actions">
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => void save()}
                >
                  {messages.personSave}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setEditing(false);
                    setName(person.NameFa || person.Name);
                    setNameEn(person.NameEn || "");
                    setNameOriginal(person.NameOriginal || "");
                    setKind(person.PersonKind as PersonKind);
                    setNotes(person.Notes);
                  }}
                >
                  {messages.cancel}
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="directory-card__title-row">
                <h3 className="directory-card__name">{person.Name}</h3>
                <span className="directory-card__badge">
                  {personKindLabel(person.PersonKind, messages)}
                </span>
              </div>
              {(person.NameEn || person.NameOriginal) ? (
                <p className="directory-card__alt-names">
                  {[person.NameOriginal, person.NameEn]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
              {person.Notes.trim() ? (
                <p className="directory-card__notes">{person.Notes}</p>
              ) : null}
              <div className="directory-card__meta">
                <BookCountBadge
                  count={count}
                  label={messages.personBooksLabel}
                />
                <button
                  type="button"
                  className="directory-card__text-btn"
                  onClick={() => setEditing(true)}
                >
                  {messages.personEdit}
                </button>
                <button
                  type="button"
                  className="directory-card__text-btn"
                  aria-expanded={open}
                  onClick={() => void toggle()}
                >
                  {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  {open ? messages.listHideItems : messages.listViewItems}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {open ? (
        <div className="directory-card__books">
          {loading ? (
            <p className="directory-card__status">
              {messages.personBooksLoading}
            </p>
          ) : books && books.length === 0 ? (
            <p className="directory-card__status">
              {messages.personBooksEmpty}
            </p>
          ) : (
            <ul>
              {books?.map((b) => (
                <li key={b.BookID}>
                  <Link
                    href={`/?openBook=${encodeURIComponent(b.BookID)}`}
                    className="directory-card__book-link"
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
    </article>
  );
}

export function PeoplePanel({ messages }: { messages: Messages }) {
  const [kind, setKind] = useState<"" | PersonKind>("");
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [name, setName] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [nameOriginal, setNameOriginal] = useState("");
  const [newKind, setNewKind] = useState<PersonKind>("author");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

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
          nameFa: name.trim(),
          nameEn: nameEn.trim() || undefined,
          nameOriginal: nameOriginal.trim() || undefined,
          personKind: newKind,
          notes: notes.trim() || undefined,
        }),
      });
      if (!res.ok) {
        setError(messages.personCreateError);
        return;
      }
      setName("");
      setNameEn("");
      setNameOriginal("");
      setNotes("");
      setShowCreate(false);
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="directory-panel">
      {messages.personDirectoryHint ? (
        <p className="directory-panel__hint">{messages.personDirectoryHint}</p>
      ) : null}

      <div className="directory-toolbar">
        <div className="directory-toolbar__search">
          <Search size={16} aria-hidden />
          <Input
            value={query}
            placeholder={messages.searchPlaceholder}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={messages.searchPlaceholder}
          />
        </div>
        <div className="directory-toolbar__filters" role="group">
          <button
            type="button"
            className={cn(
              "directory-chip",
              kind === "" && "is-active",
            )}
            onClick={() => setKind("")}
          >
            {messages.personFilterAll}
          </button>
          {PERSON_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              className={cn("directory-chip", kind === k && "is-active")}
              onClick={() => setKind(k)}
            >
              {personKindLabel(k, messages)}
            </button>
          ))}
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => setShowCreate((v) => !v)}
        >
          <Plus size={16} aria-hidden />
          {messages.personCreate}
        </Button>
      </div>

      {showCreate ? (
        <div className="directory-create">
          <h2 className="directory-create__title">{messages.personCreate}</h2>
          <div className="directory-create__grid">
            <div>
              <Label htmlFor="person-name">{messages.personNameFa}</Label>
              <Input
                id="person-name"
                value={name}
                maxLength={300}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="person-name-en">{messages.personNameEn}</Label>
              <Input
                id="person-name-en"
                value={nameEn}
                maxLength={300}
                dir="ltr"
                onChange={(e) => setNameEn(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="person-name-original">
                {messages.personNameOriginal}
              </Label>
              <Input
                id="person-name-original"
                value={nameOriginal}
                maxLength={300}
                onChange={(e) => setNameOriginal(e.target.value)}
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
            <div className="directory-create__wide">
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
          <div className="directory-create__actions">
            <Button type="button" disabled={busy} onClick={() => void create()}>
              {busy ? messages.personCreating : messages.personCreate}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => setShowCreate(false)}
            >
              {messages.cancel}
            </Button>
          </div>
        </div>
      ) : null}

      {people.length === 0 ? (
        <p className="directory-empty">{messages.personEmpty}</p>
      ) : (
        <div className="directory-grid">
          {people.map((p) => (
            <PersonCard
              key={p.PersonID}
              person={p}
              messages={messages}
              onUpdated={() => void load()}
            />
          ))}
        </div>
      )}
    </div>
  );
}
