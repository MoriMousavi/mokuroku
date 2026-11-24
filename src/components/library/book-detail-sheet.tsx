"use client";

import { useEffect, useId, useState } from "react";
import { Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BOOK_WORK_KINDS } from "@/lib/db/schema";
import type { Messages } from "@/lib/i18n";
import { workKindLabel } from "@/lib/work-kind-labels";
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
  WorkKind: string;
  Characters: string;
  PlotSummary: string;
  ReaderTakeaways: string;
  CoverPath: string | null;
  EnrichmentSource: string;
  ShelfID: string | null;
  ShelfName: string | null;
  ShelfSchemeID: string | null;
  ReadingStatus: string;
  QueuePriority: number | null;
};

type SchemeOption = {
  ShelfSchemeID: string;
  Name: string;
  IsDefault?: boolean;
};

type ShelfOption = { ShelfID: string; Name: string };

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

type EditForm = {
  title: string;
  author: string;
  publisher: string;
  translator: string;
  isbn: string;
  publishYear: string;
  language: string;
  editionNote: string;
  description: string;
  workKind: string;
  characters: string;
  plotSummary: string;
  readerTakeaways: string;
  readingStatus: "unread" | "reading" | "read";
};

function toEditForm(book: BookDetailView): EditForm {
  const status =
    book.ReadingStatus === "read" || book.ReadingStatus === "reading"
      ? book.ReadingStatus
      : "unread";
  return {
    title: book.Title,
    author: book.Author,
    publisher: book.Publisher,
    translator: book.Translator,
    isbn: book.ISBN,
    publishYear: book.PublishYear,
    language: book.Language,
    editionNote: book.EditionNote,
    description: book.Description,
    workKind: book.WorkKind || "other",
    characters: book.Characters,
    plotSummary: book.PlotSummary,
    readerTakeaways: book.ReaderTakeaways,
    readingStatus: status,
  };
}

export function BookDetailSheet({
  bookID,
  schemes,
  activeSchemeID,
  initialShelves,
  messages,
  onClose,
  onBookChanged,
}: {
  bookID: string;
  schemes: SchemeOption[];
  activeSchemeID: string;
  initialShelves: ShelfOption[];
  messages: Messages;
  onClose: () => void;
  onBookChanged?: (book: BookDetailView) => void;
}) {
  const titleId = useId();
  const [book, setBook] = useState<BookDetailView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [moveSchemeID, setMoveSchemeID] = useState(activeSchemeID);
  const [fetchedShelves, setFetchedShelves] = useState<ShelfOption[] | null>(
    null,
  );
  const [fetchedForScheme, setFetchedForScheme] = useState<string | null>(null);
  const [moveShelfID, setMoveShelfID] = useState("");
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [moveNote, setMoveNote] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);

  const moveShelves =
    moveSchemeID === activeSchemeID
      ? initialShelves
      : fetchedForScheme === moveSchemeID && fetchedShelves
        ? fetchedShelves
        : [];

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
        const schemeForBook =
          data.book.ShelfSchemeID &&
          schemes.some((s) => s.ShelfSchemeID === data.book!.ShelfSchemeID)
            ? data.book.ShelfSchemeID
            : activeSchemeID;
        setMoveSchemeID(schemeForBook);
        setMoveShelfID(data.book.ShelfID ?? "");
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
  }, [bookID, messages.bookDetailError, schemes, activeSchemeID]);

  useEffect(() => {
    if (!moveSchemeID || moveSchemeID === activeSchemeID) return;
    let cancelled = false;
    void (async () => {
      const res = await fetch(`/api/schemes/${moveSchemeID}/shelves`);
      const data = (await res.json()) as { shelves?: ShelfOption[] };
      if (cancelled || !res.ok) return;
      setFetchedShelves(data.shelves ?? []);
      setFetchedForScheme(moveSchemeID);
    })();
    return () => {
      cancelled = true;
    };
  }, [moveSchemeID, activeSchemeID]);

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

  async function saveMove() {
    if (!book) return;
    setMoving(true);
    setMoveError(null);
    setMoveNote(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(book.BookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shelfID: moveShelfID.trim() ? moveShelfID : null,
        }),
      });
      const data = (await res.json()) as {
        book?: BookDetailView;
        error?: string;
      };
      if (!res.ok || !data.book) {
        setMoveError(messages.bookMoveError);
        return;
      }
      setBook(data.book);
      setMoveShelfID(data.book.ShelfID ?? "");
      if (data.book.ShelfSchemeID) setMoveSchemeID(data.book.ShelfSchemeID);
      setMoveNote(messages.bookMoveDone);
      onBookChanged?.(data.book);
    } catch {
      setMoveError(messages.bookMoveError);
    } finally {
      setMoving(false);
    }
  }

  async function saveEdit() {
    if (!book || !editForm) return;
    if (!editForm.title.trim()) {
      setEditError(messages.bookTitleRequired);
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(book.BookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editForm.title,
          author: editForm.author,
          publisher: editForm.publisher,
          translator: editForm.translator,
          isbn: editForm.isbn,
          publishYear: editForm.publishYear,
          language: editForm.language,
          editionNote: editForm.editionNote,
          description: editForm.description,
          workKind: editForm.workKind,
          characters: editForm.characters,
          plotSummary: editForm.plotSummary,
          readerTakeaways: editForm.readerTakeaways,
          readingStatus: editForm.readingStatus,
        }),
      });
      const data = (await res.json()) as {
        book?: BookDetailView;
        error?: string;
      };
      if (!res.ok || !data.book) {
        setEditError(
          data.error === "title_required"
            ? messages.bookTitleRequired
            : messages.bookEditError,
        );
        return;
      }
      setBook(data.book);
      setEditing(false);
      setEditForm(null);
      onBookChanged?.(data.book);
    } catch {
      setEditError(messages.bookEditError);
    } finally {
      setSavingEdit(false);
    }
  }

  const coverUrl = book?.CoverPath ? `/api/covers/${book.CoverPath}` : null;
  const publisherLine = [book?.Publisher, book?.PublishYear]
    .filter((v) => v && v.trim())
    .join(" · ");

  async function uploadCover(file: File) {
    if (!book) return;
    setUploadingCover(true);
    setCoverError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(`/api/books/${encodeURIComponent(book.BookID)}/cover`, {
        method: "POST",
        body,
      });
      if (!res.ok) {
        setCoverError(messages.bookSaveError);
        return;
      }
      const detailRes = await fetch(
        `/api/books/${encodeURIComponent(book.BookID)}`,
      );
      const detail = (await detailRes.json()) as {
        book?: BookDetailView;
      };
      if (!detailRes.ok || !detail.book) {
        setCoverError(messages.bookSaveError);
        return;
      }
      setBook(detail.book);
      onBookChanged?.(detail.book);
    } catch {
      setCoverError(messages.bookSaveError);
    } finally {
      setUploadingCover(false);
    }
  }

  const hasMore =
    !!book &&
    !!(
      book.ISBN ||
      book.Language ||
      book.EditionNote ||
      book.Description ||
      book.Characters ||
      book.PlotSummary ||
      book.ReaderTakeaways ||
      book.EnrichmentSource ||
      book.QueuePriority !== null
    );

  const moveDirty =
    !!book && (moveShelfID || "") !== (book.ShelfID ?? "");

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
          <div className="book-sheet__head-actions">
            {book && !editing ? (
              <button
                type="button"
                className="scheme-icon-btn"
                aria-label={messages.bookEdit}
                title={messages.bookEdit}
                onClick={() => {
                  setEditForm(toEditForm(book));
                  setEditing(true);
                  setEditError(null);
                }}
              >
                <Pencil size={16} strokeWidth={2} />
              </button>
            ) : null}
            <button
              type="button"
              className="scheme-icon-btn"
              aria-label={messages.bookDetailClose}
              onClick={onClose}
            >
              <X size={18} strokeWidth={2} />
            </button>
          </div>
        </header>

        {loading ? (
          <p className="book-sheet__status">{messages.bookDetailLoading}</p>
        ) : error || !book ? (
          <p className="book-sheet__status is-error">
            {error ?? messages.bookDetailError}
          </p>
        ) : editing && editForm ? (
          <div className="book-sheet__body">
            <div className="book-sheet__edit">
              <div className="book-sheet__edit-row">
                <Label htmlFor="edit-title">{messages.bookTitle}</Label>
                <Input
                  id="edit-title"
                  value={editForm.title}
                  onChange={(e) =>
                    setEditForm((f) =>
                      f ? { ...f, title: e.target.value } : f,
                    )
                  }
                />
              </div>
              <div className="book-sheet__edit-row">
                <Label htmlFor="edit-author">{messages.bookAuthor}</Label>
                <Input
                  id="edit-author"
                  value={editForm.author}
                  onChange={(e) =>
                    setEditForm((f) =>
                      f ? { ...f, author: e.target.value } : f,
                    )
                  }
                />
              </div>
              <div className="book-sheet__edit-row">
                <Label htmlFor="edit-translator">
                  {messages.bookTranslator}
                </Label>
                <Input
                  id="edit-translator"
                  value={editForm.translator}
                  onChange={(e) =>
                    setEditForm((f) =>
                      f ? { ...f, translator: e.target.value } : f,
                    )
                  }
                />
              </div>
              <div className="book-sheet__edit-grid">
                <div className="book-sheet__edit-row">
                  <Label htmlFor="edit-publisher">
                    {messages.bookPublisher}
                  </Label>
                  <Input
                    id="edit-publisher"
                    value={editForm.publisher}
                    onChange={(e) =>
                      setEditForm((f) =>
                        f ? { ...f, publisher: e.target.value } : f,
                      )
                    }
                  />
                </div>
                <div className="book-sheet__edit-row">
                  <Label htmlFor="edit-year">{messages.bookYear}</Label>
                  <Input
                    id="edit-year"
                    value={editForm.publishYear}
                    onChange={(e) =>
                      setEditForm((f) =>
                        f ? { ...f, publishYear: e.target.value } : f,
                      )
                    }
                  />
                </div>
              </div>
              <div className="book-sheet__edit-grid">
                <div className="book-sheet__edit-row">
                  <Label htmlFor="edit-isbn">{messages.bookIsbn}</Label>
                  <Input
                    id="edit-isbn"
                    value={editForm.isbn}
                    onChange={(e) =>
                      setEditForm((f) =>
                        f ? { ...f, isbn: e.target.value } : f,
                      )
                    }
                  />
                </div>
                <div className="book-sheet__edit-row">
                  <Label htmlFor="edit-lang">{messages.bookLanguage}</Label>
                  <Input
                    id="edit-lang"
                    value={editForm.language}
                    onChange={(e) =>
                      setEditForm((f) =>
                        f ? { ...f, language: e.target.value } : f,
                      )
                    }
                  />
                </div>
              </div>
              <div className="book-sheet__edit-row">
                <Label htmlFor="edit-edition">{messages.bookEdition}</Label>
                <Input
                  id="edit-edition"
                  value={editForm.editionNote}
                  onChange={(e) =>
                    setEditForm((f) =>
                      f ? { ...f, editionNote: e.target.value } : f,
                    )
                  }
                />
              </div>
              <div className="book-sheet__edit-row">
                <Label htmlFor="edit-work-kind">{messages.bookWorkKind}</Label>
                <select
                  id="edit-work-kind"
                  className="scheme-select"
                  value={editForm.workKind}
                  onChange={(e) =>
                    setEditForm((f) =>
                      f ? { ...f, workKind: e.target.value } : f,
                    )
                  }
                >
                  {BOOK_WORK_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {workKindLabel(kind, messages)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="book-sheet__edit-row">
                <Label htmlFor="edit-characters">{messages.bookCharacters}</Label>
                <textarea
                  id="edit-characters"
                  className="book-sheet__textarea"
                  rows={3}
                  value={editForm.characters}
                  onChange={(e) =>
                    setEditForm((f) =>
                      f ? { ...f, characters: e.target.value } : f,
                    )
                  }
                />
              </div>
              <div className="book-sheet__edit-row">
                <Label htmlFor="edit-plot">{messages.bookPlotSummary}</Label>
                <textarea
                  id="edit-plot"
                  className="book-sheet__textarea"
                  rows={4}
                  value={editForm.plotSummary}
                  onChange={(e) =>
                    setEditForm((f) =>
                      f ? { ...f, plotSummary: e.target.value } : f,
                    )
                  }
                />
              </div>
              <div className="book-sheet__edit-row">
                <Label htmlFor="edit-takeaways">
                  {messages.bookReaderTakeaways}
                </Label>
                <textarea
                  id="edit-takeaways"
                  className="book-sheet__textarea"
                  rows={3}
                  value={editForm.readerTakeaways}
                  onChange={(e) =>
                    setEditForm((f) =>
                      f ? { ...f, readerTakeaways: e.target.value } : f,
                    )
                  }
                />
              </div>
              <div className="book-sheet__edit-row">
                <Label htmlFor="edit-status">
                  {messages.bookReadingStatus}
                </Label>
                <select
                  id="edit-status"
                  className="scheme-select"
                  value={editForm.readingStatus}
                  onChange={(e) =>
                    setEditForm((f) =>
                      f
                        ? {
                            ...f,
                            readingStatus: e.target.value as EditForm["readingStatus"],
                          }
                        : f,
                    )
                  }
                >
                  <option value="unread">{messages.readingStatusUnread}</option>
                  <option value="reading">
                    {messages.readingStatusReading}
                  </option>
                  <option value="read">{messages.readingStatusRead}</option>
                </select>
              </div>
              <div className="book-sheet__edit-row">
                <Label htmlFor="edit-desc">{messages.bookDescription}</Label>
                <textarea
                  id="edit-desc"
                  className="book-sheet__textarea"
                  rows={4}
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm((f) =>
                      f ? { ...f, description: e.target.value } : f,
                    )
                  }
                />
              </div>
              {editError ? (
                <p className="book-sheet__inline-error">{editError}</p>
              ) : null}
              <div className="book-sheet__edit-actions">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={savingEdit}
                  onClick={() => {
                    setEditing(false);
                    setEditForm(null);
                    setEditError(null);
                  }}
                >
                  {messages.cancel}
                </Button>
                <Button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => void saveEdit()}
                >
                  {savingEdit ? messages.bookSaving : messages.bookEditSave}
                </Button>
              </div>
            </div>
          </div>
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
                <label className="book-sheet__cover-upload">
                  <span>
                    {uploadingCover
                      ? messages.bookCoverUploading
                      : messages.bookCoverChange}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingCover}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void uploadCover(file);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              {coverError ? (
                <p className="book-sheet__inline-error">{coverError}</p>
              ) : null}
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
              <Field
                label={messages.bookWorkKind}
                value={workKindLabel(book.WorkKind, messages)}
              />
              <Field
                label={messages.bookPlotSummary}
                value={book.PlotSummary}
              />
              <Field
                label={messages.bookReaderTakeaways}
                value={book.ReaderTakeaways}
              />
              <Field label={messages.bookCharacters} value={book.Characters} />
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

            <div className="book-sheet__move">
              <p className="book-sheet__move-title">{messages.bookMoveShelf}</p>
              {schemes.length > 1 ? (
                <div className="book-sheet__edit-row">
                  <Label htmlFor="move-scheme">{messages.bookScheme}</Label>
                  <select
                    id="move-scheme"
                    className="scheme-select"
                    value={moveSchemeID}
                    disabled={moving}
                    onChange={(e) => {
                      setMoveSchemeID(e.target.value);
                      setMoveShelfID("");
                      setMoveNote(null);
                    }}
                  >
                    {schemes.map((s) => (
                      <option
                        key={s.ShelfSchemeID}
                        value={s.ShelfSchemeID}
                      >
                        {s.Name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <div className="book-sheet__edit-row">
                <Label htmlFor="move-shelf">{messages.bookShelf}</Label>
                <select
                  id="move-shelf"
                  className="scheme-select"
                  value={moveShelfID}
                  disabled={moving}
                  onChange={(e) => {
                    setMoveShelfID(e.target.value);
                    setMoveNote(null);
                  }}
                >
                  <option value="">{messages.bookShelfNone}</option>
                  {moveShelves.map((s) => (
                    <option key={s.ShelfID} value={s.ShelfID}>
                      {s.Name}
                    </option>
                  ))}
                </select>
              </div>
              {moveError ? (
                <p className="book-sheet__inline-error">{moveError}</p>
              ) : null}
              {moveNote ? (
                <p className="book-sheet__inline-ok">{moveNote}</p>
              ) : null}
              <Button
                type="button"
                size="sm"
                disabled={moving || !moveDirty}
                onClick={() => void saveMove()}
              >
                {moving ? messages.bookMoving : messages.bookMoveSave}
              </Button>
            </div>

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
