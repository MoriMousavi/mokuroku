"use client";

import { CoverThumbnailImage } from "@/components/ui/cover-thumbnail";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, ChevronDown, ChevronUp, Plus, Search, X } from "lucide-react";
import { AuthorLinks, BookLink } from "@/components/library/book-links";
import { useSheetZIndex } from "@/lib/use-sheet-z-index";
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
import { ListLoading } from "@/components/ui/list-loading";
import { RatingBadge } from "@/components/ui/rating-badge";
import type { Messages } from "@/lib/i18n";
import { normalizeRating } from "@/lib/rating";
import { shuffle } from "@/lib/shuffle";
import { cn } from "@/lib/utils";

export type PublisherRow = {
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

export function PublisherCard({
  publisher,
  messages,
  onUpdated,
  autoOpen = false,
  autoEdit = false,
  isAdmin = false,
  onClosed,
}: {
  publisher: PublisherRow;
  messages: Messages;
  onUpdated: () => void;
  autoOpen?: boolean;
  autoEdit?: boolean;
  isAdmin?: boolean;
  onClosed?: () => void;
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

  async function expand(next: boolean) {
    setOpen(next);
    if (!next) onClosed?.();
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

  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoEdit) {
      void expand(true);
      setEditing(true);
      return;
    }
    if (autoOpen && !autoOpened.current) {
      autoOpened.current = true;
      void expand(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen, autoEdit]);

  async function toggle() {
    await expand(!open);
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

  const sheetZIndex = useSheetZIndex(open);

  const card = (
    <article
      className={cn(
        "person-accordion",
        open && "is-open",
        editing && "is-editing",
      )}
      style={open && sheetZIndex ? { zIndex: sheetZIndex } : undefined}
    >
      {open ? (
        <button
          type="button"
          className="book-sheet__backdrop"
          aria-label={messages.personClose}
          onClick={() => void expand(false)}
        />
      ) : null}
      {open ? (
        <button
          type="button"
          className="book-sheet__close person-accordion__close"
          aria-label={messages.personClose}
          onClick={() => void expand(false)}
        >
          <X size={22} strokeWidth={2.4} />
        </button>
      ) : null}
      <div className="person-accordion__summary">
        <label
          className="directory-card__avatar-wrap person-accordion__avatar"
          onClick={(e) => e.stopPropagation()}
        >
          <span
            className={cn(
              "directory-card__avatar",
              "directory-card__avatar--logo",
              !photoUrl && "is-initial",
            )}
          >
            {photoUrl ? (
              <CoverThumbnailImage path={photoPath!} alt="" onError={() => setPhotoBroken(true)} />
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

        <button
          type="button"
          className="person-accordion__toggle"
          aria-expanded={open}
          onClick={() => void toggle()}
        >
          <div className="person-accordion__heading">
            <h3 className="directory-card__name">{publisher.Name}</h3>
            <BookCountBadge
              count={publisher.BookCount ?? 0}
              label={messages.publisherBooksLabel}
            />
            <RatingBadge
              value={publisher.UserRating}
              label={messages.entityRating}
            />
          </div>
          {publisher.NameEn?.trim() ? (
            <p className="directory-card__alt-names" dir="ltr">
              {publisher.NameEn}
            </p>
          ) : null}
          <div className="person-accordion__summary-meta">
            <span className="person-accordion__hint">
              {open
                ? messages.personCollapseDetails
                : messages.personExpandDetails}
            </span>
            {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </div>
        </button>
      </div>

      {editing ? (
        <div className="person-accordion__panel directory-card__edit">
          <h4 className="directory-create__title">{messages.publisherEdit}</h4>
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
                setError(null);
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
          <div className="directory-create__grid">
            <div>
              <Label htmlFor={`pub-edit-name-${publisher.PublisherID}`}>
                {messages.publisherName}
              </Label>
              <Input
                id={`pub-edit-name-${publisher.PublisherID}`}
                value={name}
                maxLength={300}
                disabled={!canEdit || busy}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor={`pub-edit-en-${publisher.PublisherID}`}>
                {messages.publisherNameLatin}
              </Label>
              <Input
                id={`pub-edit-en-${publisher.PublisherID}`}
                value={nameEn}
                maxLength={300}
                dir="ltr"
                disabled={!canEdit || busy}
                onChange={(e) => setNameEn(e.target.value)}
              />
            </div>
            <div className="directory-create__wide">
              <Label>{messages.entityRating}</Label>
              <BookRating
                value={rating}
                clearLabel={messages.entityRatingClear}
                disabled={busy}
                onChange={setRating}
              />
            </div>
            <div className="directory-create__wide">
              <Label htmlFor={`pub-edit-notes-${publisher.PublisherID}`}>
                {messages.publisherNotes}
              </Label>
              <Input
                id={`pub-edit-notes-${publisher.PublisherID}`}
                value={notes}
                maxLength={2000}
                disabled={busy}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            {canEdit ? (
              <div className="directory-create__wide">
                <Label>{messages.personProfileBooks}</Label>
                <CatalogWorkEditor
                  works={works}
                  disabled={busy}
                  messages={messages}
                  onChange={setWorks}
                />
              </div>
            ) : null}
          </div>
          {!canEdit ? (
            <p className="directory-card__status">
              {messages.sharedReadOnlyNote}
            </p>
          ) : null}
          {error ? <p className="settings-card__error">{error}</p> : null}
        </div>
      ) : open ? (
        <div className="person-accordion__panel">
          <div className="person-accordion__rating">
            <Label>{messages.entityRating}</Label>
            <BookRating
              value={publisher.UserRating ?? null}
              clearLabel={messages.entityRatingClear}
              onChange={(next) => void saveRating(next)}
            />
          </div>
          {publisher.Notes.trim() ? (
            <p className="directory-card__notes">{publisher.Notes}</p>
          ) : null}
          <div className="directory-card__books person-accordion__books">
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
                    <BookLink
                      bookID={b.BookID}
                      className="directory-card__book-link"
                    >
                      {b.Title}
                    </BookLink>
                    {b.Translator?.trim() ? (
                      <>
                        {" — "}
                        <AuthorLinks names={b.Translator} />
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <h4 className="person-detail__title">
              {messages.personProfileBooks}
            </h4>
            <CatalogWorkList
              works={profileWorks}
              empty={messages.personProfileBooksEmpty}
            />
          </div>
          <div className="directory-card__meta person-accordion__actions">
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
          </div>
          {error ? (
            <p className="directory-card__status" role="alert">
              {error}
            </p>
          ) : null}
          <div className="person-accordion__panel-close">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void expand(false)}
            >
              {messages.personCollapseDetails}
            </Button>
          </div>
        </div>
      ) : null}
    </article>
  );

  if (open && typeof document !== "undefined") {
    return createPortal(card, document.body);
  }
  return card;
}

export function PublishersPanel({
  messages,
  isAdmin = false,
  initialQuery = "",
  initialEdit = false,
}: {
  messages: Messages;
  isAdmin?: boolean;
  initialQuery?: string;
  initialEdit?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [sort, setSort] = useState<"random" | "name" | "rating" | "books">(
    "random",
  );
  const [publishers, setPublishers] = useState<PublisherRow[]>([]);
  const [name, setName] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [notes, setNotes] = useState("");
  const [createRating, setCreateRating] = useState<number | null>(null);
  const [works, setWorks] = useState<CatalogWork[]>([]);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [createdReview, setCreatedReview] = useState<{
    PublisherID: string;
    Name: string;
    UserRating: number | null;
  } | null>(null);
  const [focusPublisherID, setFocusPublisherID] = useState<string | null>(
    null,
  );
  const [listLoading, setListLoading] = useState(true);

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
    setCreateRating(null);
    setWorks([]);
    setLogoFile(null);
    setLogoPreview(null);
  }

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    try {
      const res = await fetch(`/api/publishers?${params.toString()}`);
      const data = (await res.json()) as { publishers?: PublisherRow[] };
      if (res.ok) setPublishers(data.publishers ?? []);
    } finally {
      setListLoading(false);
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    if (sort === "name") {
      return [...publishers].sort((a, b) => a.Name.localeCompare(b.Name, "fa"));
    }
    if (sort === "rating") {
      return [...publishers].sort((a, b) => {
        const ar = a.UserRating ?? -1;
        const br = b.UserRating ?? -1;
        if (br !== ar) return br - ar;
        return a.Name.localeCompare(b.Name, "fa");
      });
    }
    if (sort === "books") {
      return [...publishers].sort((a, b) => {
        const byCount = (b.BookCount ?? 0) - (a.BookCount ?? 0);
        return byCount !== 0 ? byCount : a.Name.localeCompare(b.Name, "fa");
      });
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
          userRating: normalizeRating(createRating),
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
      const created = data.publisher;
      resetCreateFields();
      if (!andAdd) {
        setShowCreate(false);
        if (created && !data.queued) {
          setCreatedReview({
            PublisherID: created.PublisherID,
            Name: created.Name,
            UserRating: created.UserRating ?? createRating,
          });
        } else {
          setCreatedReview(null);
        }
      } else {
        setCreatedReview(null);
      }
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
            onChange={(e) =>
              setSort(e.target.value as "random" | "name" | "rating" | "books")
            }
          >
            <option value="random">{messages.personSortRandom}</option>
            <option value="name">{messages.personSortName}</option>
            <option value="rating">{messages.personSortRating}</option>
            <option value="books">{messages.personSortBooks}</option>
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
              <Label>{messages.entityRating}</Label>
              <BookRating
                value={createRating}
                clearLabel={messages.entityRatingClear}
                disabled={busy}
                onChange={setCreateRating}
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

      {createdReview ? (
        <section
          className="directory-create-review surface-panel"
          aria-live="polite"
        >
          <h2 className="directory-create-review__title">
            «{createdReview.Name}» {messages.createReviewSaved}
          </h2>
          <p className="directory-create-review__meta">
            {messages.bookPublisher}
            {createdReview.UserRating != null
              ? ` · ${messages.entityRating}: ${createdReview.UserRating}`
              : ""}
          </p>
          <div className="directory-create-review__actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setFocusPublisherID(createdReview.PublisherID);
                setCreatedReview(null);
              }}
            >
              {messages.bookEdit}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCreatedReview(null)}
            >
              {messages.personClose}
            </Button>
          </div>
        </section>
      ) : null}

      {notice ? <p className="directory-panel__hint">{notice}</p> : null}

      {listLoading ? (
        <ListLoading label={messages.bookDetailLoading} />
      ) : publishers.length === 0 ? (
        <p className="directory-empty">{messages.publisherEmpty}</p>
      ) : (
        <div className="directory-grid person-accordion-list">
          {shown.map((p) => (
            <PublisherCard
              key={p.PublisherID}
              publisher={p}
              messages={messages}
              isAdmin={isAdmin}
              autoOpen={
                focusPublisherID === p.PublisherID ||
                (!!query.trim() &&
                  (shown.length === 1 || p.Name.trim() === query.trim()))
              }
              autoEdit={
                focusPublisherID === p.PublisherID ||
                (initialEdit &&
                  !!query.trim() &&
                  (shown.length === 1 || p.Name.trim() === query.trim()))
              }
              onUpdated={() => {
                if (focusPublisherID === p.PublisherID) {
                  setFocusPublisherID(null);
                }
                void load();
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
