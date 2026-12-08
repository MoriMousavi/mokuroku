"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Camera, ChevronDown, ChevronUp, Plus, Search } from "lucide-react";
import {
  CatalogWorkEditor,
  CatalogWorkList,
} from "@/components/catalog/catalog-work-fields";
import {
  parseCatalogWorks,
  type CatalogWork,
} from "@/lib/catalogs/catalog-works";
import { BookCountBadge } from "@/components/library/book-count-badge";
import { BookRating } from "@/components/ui/book-rating";
import { Button } from "@/components/ui/button";
import { ImageSlot } from "@/components/ui/image-slot";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Messages } from "@/lib/i18n";
import { normalizeRating } from "@/lib/rating";
import { shuffle } from "@/lib/shuffle";
import { cn } from "@/lib/utils";

type PublisherRow = {
  PublisherID: string;
  Name: string;
  NameEn?: string;
  Notes: string;
  Works?: string;
  PhotoPath?: string | null;
  UserRating?: number | null;
  BookCount?: number;
  CanEdit?: boolean;
};

type PublisherBook = {
  BookID: string;
  Title: string;
  Publisher?: string;
  Translator?: string;
};

function PublisherCard({
  publisher,
  messages,
  onUpdated,
  isAdmin = false,
}: {
  publisher: PublisherRow;
  messages: Messages;
  onUpdated: () => void;
  isAdmin?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [books, setBooks] = useState<PublisherBook[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(publisher.Name);
  const [nameEn, setNameEn] = useState(publisher.NameEn ?? "");
  const [notes, setNotes] = useState(publisher.Notes);
  const [works, setWorks] = useState<CatalogWork[]>(() =>
    parseCatalogWorks(publisher.Works),
  );
  const [rating, setRating] = useState<number | null>(
    publisher.UserRating ?? null,
  );
  const [photoPath, setPhotoPath] = useState(publisher.PhotoPath ?? null);
  const [photoBroken, setPhotoBroken] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canEdit = isAdmin || publisher.CanEdit !== false;
  const profileWorks = parseCatalogWorks(publisher.Works);

  useEffect(() => {
    setName(publisher.Name);
    setNameEn(publisher.NameEn ?? "");
    setNotes(publisher.Notes);
    setWorks(parseCatalogWorks(publisher.Works));
    setRating(publisher.UserRating ?? null);
    setPhotoPath(publisher.PhotoPath ?? null);
    setPhotoBroken(false);
  }, [publisher]);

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

  async function save() {
    setBusy(true);
    try {
      const res = await fetch(`/api/publishers/${publisher.PublisherID}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          canEdit
            ? {
                name: name.trim(),
                nameEn: nameEn.trim(),
                notes: notes.trim(),
                userRating: normalizeRating(rating),
                works,
              }
            : { notes: notes.trim(), userRating: normalizeRating(rating) },
        ),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        queued?: boolean;
      };
      if (data.queued) {
        setError(messages.personQueuedNotice);
        setEditing(false);
        onUpdated();
        return;
      }
      if (!res.ok) {
        setError(
          data.error === "duplicate_name"
            ? messages.sharedDuplicateName
            : data.error === "shared_readonly"
              ? messages.sharedForbidden
              : messages.publisherCreateError,
        );
        return;
      }
      setError(null);
      setEditing(false);
      onUpdated();
    } finally {
      setBusy(false);
    }
  }

  async function saveRating(userRating: number | null) {
    setRating(userRating);
    const res = await fetch(`/api/publishers/${publisher.PublisherID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userRating: normalizeRating(userRating) }),
    });
    if (res.ok) onUpdated();
  }

  async function remove() {
    if (!window.confirm(messages.publisherDeleteConfirm)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/publishers/${publisher.PublisherID}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(
          data.error === "in_use_by_others"
            ? messages.sharedInUseByOthers
            : data.error === "shared_readonly"
              ? messages.sharedForbidden
              : messages.publisherDeleteError,
        );
        return;
      }
      onUpdated();
    } catch {
      setError(messages.publisherDeleteError);
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(file: File) {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(
        `/api/publishers/${publisher.PublisherID}/photo`,
        { method: "POST", body },
      );
      const data = (await res.json()) as { photoPath?: string };
      if (res.ok && data.photoPath) {
        setPhotoPath(data.photoPath);
        onUpdated();
      }
    } finally {
      setUploading(false);
    }
  }

  const photoUrl =
    photoPath && !photoBroken ? `/api/covers/${photoPath}` : null;
  return (
    <article className="directory-card">
      <div className="directory-card__top">
        <label className="directory-card__avatar-wrap">
          <span
            className={cn(
              "directory-card__avatar",
              "directory-card__avatar--logo",
              !photoUrl && "is-initial",
            )}
          >
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" onError={() => setPhotoBroken(true)} />
            ) : (
              publisher.Name.slice(0, 1)
            )}
          </span>
          {canEdit ? (
            <span className="directory-card__avatar-action">
              <Camera size={14} strokeWidth={2} aria-hidden />
              <span>
                {uploading
                  ? messages.publisherPhotoUploading
                  : messages.publisherPhotoChange}
              </span>
            </span>
          ) : null}
          <input
            type="file"
            accept="image/*"
            disabled={uploading || !canEdit}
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
                disabled={!canEdit}
                onChange={(e) => setName(e.target.value)}
                aria-label={messages.publisherName}
              />
              <Input
                value={nameEn}
                maxLength={300}
                dir="ltr"
                disabled={!canEdit}
                onChange={(e) => setNameEn(e.target.value)}
                aria-label={messages.publisherNameLatin}
                placeholder={messages.publisherNameLatin}
              />
              <Input
                value={notes}
                maxLength={2000}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={messages.publisherNotes}
              />
              {canEdit ? (
                <div>
                  <Label>{messages.personProfileBooks}</Label>
                  <CatalogWorkEditor
                    works={works}
                    disabled={busy}
                    messages={messages}
                    onChange={setWorks}
                  />
                </div>
              ) : null}
              {!canEdit ? (
                <p className="directory-card__status">
                  {messages.sharedReadOnlyNote}
                </p>
              ) : null}
              {error ? <p className="settings-card__error">{error}</p> : null}
              <div className="directory-card__edit-actions">
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => void save()}
                >
                  {messages.publisherSave}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setEditing(false);
                    setName(publisher.Name);
                    setNameEn(publisher.NameEn ?? "");
                    setNotes(publisher.Notes);
                    setWorks(parseCatalogWorks(publisher.Works));
                    setRating(publisher.UserRating ?? null);
                  }}
                >
                  {messages.cancel}
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="directory-card__title-row">
                <h3 className="directory-card__name">{publisher.Name}</h3>
                <BookCountBadge
                  count={publisher.BookCount ?? 0}
                  label={messages.publisherBooksLabel}
                />
              </div>
              {publisher.NameEn?.trim() ? (
                <p className="directory-card__latin" dir="ltr">
                  {publisher.NameEn}
                </p>
              ) : null}
              {publisher.Notes.trim() ? (
                <p className="directory-card__notes">{publisher.Notes}</p>
              ) : null}
              <div className="directory-card__rating">
                <BookRating
                  value={publisher.UserRating ?? null}
                  clearLabel={messages.entityRatingClear}
                  onChange={(next) => void saveRating(next)}
                />
              </div>
              <div className="directory-card__meta">
                <button
                  type="button"
                  className="directory-card__text-btn"
                  onClick={() => setEditing(true)}
                >
                  {messages.publisherEdit}
                </button>
                {canEdit ? (
                  <button
                    type="button"
                    className="directory-card__text-btn is-danger"
                    disabled={busy}
                    onClick={() => void remove()}
                  >
                    {messages.publisherDelete}
                  </button>
                ) : null}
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
              {error && !editing ? (
                <p className="directory-card__status" role="alert">
                  {error}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>

      {open ? (
        <div className="directory-card__books">
          <h4 className="person-detail__title">
            {messages.personLibraryBooks}
          </h4>
          {loading ? (
            <p className="directory-card__status">
              {messages.publisherBooksLoading}
            </p>
          ) : !books || books.length === 0 ? (
            <p className="directory-card__status">
              {messages.publisherBooksEmpty}
            </p>
          ) : (
            <ul className="catalog-works__list">
              {books.map((b) => (
                <li key={b.BookID}>
                  <Link
                    href={`/?openBook=${encodeURIComponent(b.BookID)}`}
                    className="directory-card__book-link"
                  >
                    {b.Title}
                  </Link>
                  {[b.Publisher, b.Translator]
                    .map((part) => (part ?? "").trim())
                    .filter(Boolean)
                    .map((part) => ` — ${part}`)}
                </li>
              ))}
            </ul>
          )}
          <h4 className="person-detail__title">{messages.personProfileBooks}</h4>
          <CatalogWorkList
            works={profileWorks}
            empty={messages.personProfileBooksEmpty}
          />
        </div>
      ) : null}
    </article>
  );
}

export function PublishersPanel({
  messages,
  isAdmin = false,
}: {
  messages: Messages;
  isAdmin?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"random" | "name">("random");
  const [publishers, setPublishers] = useState<PublisherRow[]>([]);
  const [name, setName] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [notes, setNotes] = useState("");
  const [works, setWorks] = useState<CatalogWork[]>([]);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview);
    };
  }, [logoPreview]);

  function resetCreateFields() {
    if (logoPreview) URL.revokeObjectURL(logoPreview);
    setName("");
    setNameEn("");
    setNotes("");
    setWorks([]);
    setLogoFile(null);
    setLogoPreview(null);
  }

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    const res = await fetch(`/api/publishers?${params.toString()}`);
    const data = (await res.json()) as { publishers?: PublisherRow[] };
    if (res.ok) setPublishers(data.publishers ?? []);
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    if (sort === "name") {
      return [...publishers].sort((a, b) => a.Name.localeCompare(b.Name, "fa"));
    }
    return shuffle(publishers);
  }, [publishers, sort]);

  async function create(andAdd = false) {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/publishers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          nameEn: nameEn.trim() || undefined,
          notes: notes.trim() || undefined,
          works,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        existing?: boolean;
        queued?: boolean;
        publisher?: PublisherRow;
      };
      if (!res.ok) {
        setError(messages.publisherCreateError);
        return;
      }
      const id = data.publisher?.PublisherID;
      if (id && logoFile) {
        const body = new FormData();
        body.append("file", logoFile);
        await fetch(`/api/publishers/${id}/photo`, {
          method: "POST",
          body,
        });
      }
      resetCreateFields();
      if (!andAdd) setShowCreate(false);
      setNotice(
        data.queued
          ? messages.personQueuedNotice
          : data.existing
            ? messages.sharedReusedNotice
            : null,
      );
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="directory-panel">
      {messages.publisherDirectoryHint ? (
        <p className="directory-panel__hint">{messages.publisherDirectoryHint}</p>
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
        <label className="person-sort">
          <span className="sr-only">{messages.personSortLabel}</span>
          <select
            aria-label={messages.personSortLabel}
            value={sort}
            onChange={(e) => setSort(e.target.value as "random" | "name")}
          >
            <option value="random">{messages.personSortRandom}</option>
            <option value="name">{messages.personSortName}</option>
          </select>
        </label>
        <Button
          type="button"
          size="sm"
          onClick={() => setShowCreate((v) => !v)}
        >
          <Plus size={16} aria-hidden />
          {messages.publisherCreate}
        </Button>
      </div>

      {showCreate ? (
        <div className="directory-create">
          <h2 className="directory-create__title">{messages.publisherCreate}</h2>
          <div className="directory-create__grid">
            <div className="directory-create__logo">
              <Label>{messages.publisherPhotoSelect}</Label>
              <ImageSlot
                shape="avatar"
                className="directory-card__avatar--logo"
                src={logoPreview}
                initial={name}
                busy={busy}
                changeLabel={messages.publisherPhotoSelect}
                onFile={(file) => {
                  if (logoPreview) URL.revokeObjectURL(logoPreview);
                  setLogoFile(file);
                  setLogoPreview(URL.createObjectURL(file));
                }}
              />
            </div>
            <div>
              <Label htmlFor="pub-name">{messages.publisherName}</Label>
              <Input
                id="pub-name"
                value={name}
                maxLength={300}
                disabled={busy}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="pub-name-en">{messages.publisherNameLatin}</Label>
              <Input
                id="pub-name-en"
                value={nameEn}
                maxLength={300}
                dir="ltr"
                disabled={busy}
                onChange={(e) => setNameEn(e.target.value)}
              />
            </div>
            <div className="directory-create__wide">
              <Label>{messages.personProfileBooks}</Label>
              <CatalogWorkEditor
                works={works}
                disabled={busy}
                messages={messages}
                onChange={setWorks}
              />
            </div>
            <div className="directory-create__wide">
              <Label htmlFor="pub-notes">{messages.publisherNotes}</Label>
              <Input
                id="pub-notes"
                value={notes}
                maxLength={2000}
                disabled={busy}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
          {error ? <p className="settings-card__error">{error}</p> : null}
          <div className="directory-create__actions">
            <Button
              type="button"
              disabled={busy || !name.trim()}
              onClick={() => void create(false)}
            >
              {busy ? messages.publisherCreating : messages.publisherCreate}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy || !name.trim()}
              onClick={() => void create(true)}
            >
              {messages.saveAndAdd}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                resetCreateFields();
                setShowCreate(false);
                setError(null);
              }}
            >
              {messages.cancel}
            </Button>
          </div>
        </div>
      ) : null}

      {notice ? <p className="directory-panel__hint">{notice}</p> : null}

      {publishers.length === 0 ? (
        <p className="directory-empty">{messages.publisherEmpty}</p>
      ) : (
        <div className="directory-grid">
          {shown.map((p) => (
            <PublisherCard
              key={p.PublisherID}
              publisher={p}
              messages={messages}
              isAdmin={isAdmin}
              onUpdated={() => void load()}
            />
          ))}
        </div>
      )}
    </div>
  );
}
