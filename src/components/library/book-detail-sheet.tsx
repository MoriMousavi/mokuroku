"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BookCharactersEditor } from "@/components/library/book-characters-editor";
import { BookRating } from "@/components/ui/book-rating";
import {
  parseBookCharacters,
  serializeBookCharacters,
  type BookCharacter,
} from "@/lib/catalogs/book-characters";
import { CoverColorPicker } from "@/components/ui/cover-color-picker";
import { BookLanguageFields } from "@/components/library/book-language-fields";
import { JalaliDatePicker } from "@/components/ui/jalali-date-picker";
import { BOOK_TYPES, READING_STATUSES } from "@/lib/catalogs/book-catalogs";
import {
  coverInkClass,
  getCoverColor,
  hashCoverTone,
} from "@/lib/catalogs/cover-colors";
import { compareIsoDates } from "@/lib/dates/jalali";
import type { Messages } from "@/lib/i18n";
import { DEFAULT_LANGUAGE_CODE } from "@/lib/languages";
import type { BookPlacementView } from "@/lib/placements";
import { normalizeRating } from "@/lib/rating";
import { workKindLabel } from "@/lib/work-kind-labels";
import { cn } from "@/lib/utils";

export type BookPersonChip = {
  PersonID: string;
  Name: string;
  Role: string;
  PhotoPath: string | null;
};

export type BookDetailView = {
  BookID: string;
  LibraryID: string;
  WorkID?: string;
  Title: string;
  TitleFa?: string;
  TitleEn?: string;
  TitleOriginal?: string;
  Author: string;
  Publisher: string;
  Translator: string;
  ISBN: string;
  PublishYear: string;
  Language: string;
  OriginalLanguage?: string;
  SourceLanguage?: string;
  IsTranslation?: boolean;
  EditionNote: string;
  Description: string;
  WorkKind: string;
  PrimaryCategory?: string;
  Genres?: string[];
  Topics?: string[];
  Keywords?: string[];
  PrintRun?: string;
  EditionNumber?: string;
  VolumeNumber?: string;
  TotalVolumes?: string;
  CoverPriceAmount?: number | null;
  CoverPriceCurrency?: string;
  BookFormat?: string;
  BindingType?: string;
  TrimSize?: string;
  PageCount?: number | null;
  AcquiredDate?: string;
  PurchasePriceAmount?: number | null;
  PurchasePriceCurrency?: string;
  Bookstore?: string;
  IsGift?: boolean;
  GiftFrom?: string;
  StorageLocation?: string;
  PhysicalCondition?: string;
  PersonalNote?: string;
  ReadingStartedAt?: string;
  ReadingFinishedAt?: string;
  ReadingProgressPercent?: number;
  ReadingNotes?: string;
  Quotes?: string;
  Characters: string;
  PlotSummary: string;
  ReaderTakeaways: string;
  CoverPath: string | null;
  CoverColor?: string;
  EnrichmentSource: string;
  ShelfID: string | null;
  ShelfName: string | null;
  ShelfSchemeID: string | null;
  ReadingStatus: string;
  UserRating: number | null;
  QueuePriority: number | null;
  PurchaseQueuePriority: number | null;
  PurchasedDateTime?: string | null;
  Placements: BookPlacementView[];
  People?: BookPersonChip[];
  PublisherInfo?: {
    PublisherID: string;
    Name: string;
    PhotoPath: string | null;
    Notes: string;
  } | null;
  BookstoreInfo?: {
    BookstoreID: string;
    Name: string;
    PhotoPath: string | null;
  } | null;
};

type SchemeOption = {
  ShelfSchemeID: string;
  Name: string;
  IsDefault?: boolean;
};

type ShelfOption = { ShelfID: string; Name: string };

type OwnerLibrary = { LibraryID: string; Name: string };

type BibForm = {
  title: string;
  titleEn: string;
  titleOriginal: string;
  author: string;
  translator: string;
  publisher: string;
  publishYear: string;
  isbn: string;
  language: string;
  isTranslation: boolean;
  originalLanguage: string;
  sourceLanguage: string;
  contentLanguage: string;
  editionNote: string;
  description: string;
  workKind: string;
  enrichmentSource: string;
  coverColor: string;
};

type ReadingForm = {
  readingStatus: "unread" | "reading" | "read" | "abandoned";
  readingStartedAt: string;
  readingFinishedAt: string;
  readingProgressPercent: number;
  readingNotes: string;
  quotes: string;
  userRating: number | null;
  charactersEnabled: boolean;
  charactersList: BookCharacter[];
  plotSummary: string;
  readerTakeaways: string;
};

function statusLabel(status: string, messages: Messages) {
  if (status === "read") return messages.readingStatusRead;
  if (status === "reading") return messages.readingStatusReading;
  if (status === "abandoned") return messages.readingStatusAbandoned;
  return messages.readingStatusUnread;
}

function coverFallbackClass(book: BookDetailView) {
  const palette = getCoverColor(book.CoverColor);
  if (palette) {
    return cn(`cover-swatch-${palette.id}`, coverInkClass(palette.luminance));
  }
  const tone = hashCoverTone(book.Title);
  return cn(tone.className, coverInkClass(tone.luminance));
}

function toBibForm(book: BookDetailView): BibForm {
  return {
    title: book.TitleFa || book.Title,
    titleEn: book.TitleEn || "",
    titleOriginal: book.TitleOriginal || "",
    author: book.Author,
    translator: book.Translator,
    publisher: book.Publisher,
    publishYear: book.PublishYear,
    isbn: book.ISBN,
    language: book.Language,
    isTranslation: !!book.IsTranslation,
    originalLanguage:
      book.OriginalLanguage || book.Language || DEFAULT_LANGUAGE_CODE,
    sourceLanguage: book.SourceLanguage || "",
    contentLanguage: book.Language || DEFAULT_LANGUAGE_CODE,
    editionNote: book.EditionNote,
    description: book.Description,
    workKind: book.WorkKind || "other",
    enrichmentSource: book.EnrichmentSource,
    coverColor: book.CoverColor || "",
  };
}

function toReadingForm(book: BookDetailView): ReadingForm {
  const status =
    book.ReadingStatus === "read" ||
    book.ReadingStatus === "reading" ||
    book.ReadingStatus === "abandoned"
      ? book.ReadingStatus
      : "unread";
  const charactersList = parseBookCharacters(book.Characters);
  return {
    readingStatus: status,
    readingStartedAt: book.ReadingStartedAt ?? "",
    readingFinishedAt: book.ReadingFinishedAt ?? "",
    readingProgressPercent: book.ReadingProgressPercent ?? 0,
    readingNotes: book.ReadingNotes ?? "",
    quotes: book.Quotes ?? "",
    userRating: book.UserRating ?? null,
    charactersEnabled: charactersList.length > 0,
    charactersList,
    plotSummary: book.PlotSummary,
    readerTakeaways: book.ReaderTakeaways,
  };
}

function SectionToggle({
  title,
  open,
  onToggle,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="book-sheet__section-toggle"
      aria-expanded={open}
      onClick={onToggle}
    >
      <span>{title}</span>
      {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
    </button>
  );
}

function BookViewSummary({
  book,
  messages,
}: {
  book: BookDetailView;
  messages: Messages;
}) {
  const rating = normalizeRating(book.UserRating);
  const rows: Array<{ label: string; value: string }> = [];
  const push = (label: string, value: string | number | null | undefined) => {
    const text = value === null || value === undefined ? "" : String(value).trim();
    if (text) rows.push({ label, value: text });
  };
  push(messages.bookPublisher, book.Publisher);
  push(messages.bookTranslator, book.Translator);
  push(messages.bookYear, book.PublishYear);
  push(messages.bookPageCount, book.PageCount);
  push(messages.bookIsbn, book.ISBN);
  if (rating !== null) {
    push(
      messages.bookUserRating,
      `${rating.toLocaleString("fa-IR")} ${messages.bookViewRatingValue}`,
    );
  }
  const notes: Array<{ label: string; value: string }> = [];
  if (book.Description?.trim()) {
    notes.push({ label: messages.bookDescription, value: book.Description });
  }
  if (book.PersonalNote?.trim()) {
    notes.push({ label: messages.bookPersonalNote, value: book.PersonalNote });
  }
  if (book.ReadingNotes?.trim()) {
    notes.push({ label: messages.bookReadingNotes, value: book.ReadingNotes });
  }

  return (
    <div className="book-sheet__view">
      {rows.length > 0 ? (
        <dl className="book-sheet__view-facts">
          {rows.map((row) => (
            <div key={row.label} className="book-sheet__view-fact">
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {notes.map((note) => (
        <section key={note.label} className="book-sheet__view-note">
          <h3>{note.label}</h3>
          <p>{note.value}</p>
        </section>
      ))}
    </div>
  );
}

function PlacementRow({
  library,
  placement,
  messages,
  bookID,
  onUpdated,
}: {
  library: OwnerLibrary;
  placement: BookPlacementView | undefined;
  messages: Messages;
  bookID: string;
  onUpdated: (book: BookDetailView) => void;
}) {
  const [schemeID, setSchemeID] = useState(placement?.ShelfSchemeID ?? "");
  const [shelfID, setShelfID] = useState(placement?.ShelfID ?? "");
  const [schemes, setSchemes] = useState<SchemeOption[]>([]);
  const [fetchedShelves, setFetchedShelves] = useState<ShelfOption[] | null>(null);
  const [fetchedForScheme, setFetchedForScheme] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shelves =
    !schemeID
      ? []
      : fetchedForScheme === schemeID && fetchedShelves
        ? fetchedShelves
        : [];

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetch(
        `/api/libraries/${encodeURIComponent(library.LibraryID)}/schemes`,
      );
      const data = (await res.json()) as { schemes?: SchemeOption[] };
      if (cancelled || !res.ok) return;
      const list = data.schemes ?? [];
      setSchemes(list);
      setSchemeID((current) => {
        if (current) return current;
        return (
          placement?.ShelfSchemeID ??
          list.find((s) => s.IsDefault)?.ShelfSchemeID ??
          list[0]?.ShelfSchemeID ??
          ""
        );
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [library.LibraryID, placement?.ShelfSchemeID]);

  useEffect(() => {
    if (!schemeID) return;
    let cancelled = false;
    void (async () => {
      const res = await fetch(
        `/api/schemes/${encodeURIComponent(schemeID)}/shelves`,
      );
      const data = (await res.json()) as { shelves?: ShelfOption[] };
      if (cancelled || !res.ok) return;
      setFetchedShelves(data.shelves ?? []);
      setFetchedForScheme(schemeID);
    })();
    return () => {
      cancelled = true;
    };
  }, [schemeID]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(bookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          placement: {
            libraryID: library.LibraryID,
            shelfID: shelfID.trim() ? shelfID : null,
          },
        }),
      });
      const data = (await res.json()) as {
        book?: BookDetailView;
        error?: string;
      };
      if (!res.ok || !data.book) {
        setError(messages.bookMoveError);
        return;
      }
      onUpdated(data.book);
    } catch {
      setError(messages.bookMoveError);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!placement) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(bookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          removePlacementLibraryID: library.LibraryID,
        }),
      });
      const data = (await res.json()) as {
        book?: BookDetailView;
      };
      if (!res.ok || !data.book) {
        setError(messages.bookMoveError);
        return;
      }
      setShelfID("");
      onUpdated(data.book);
    } catch {
      setError(messages.bookMoveError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="book-sheet__placement-row">
      <p className="book-sheet__placement-lib">{library.Name}</p>
      {schemes.length > 1 ? (
        <div className="book-sheet__edit-row">
          <Label>{messages.bookPlacementScheme}</Label>
          <select
            className="scheme-select"
            value={schemeID}
            disabled={busy}
            onChange={(e) => {
              setSchemeID(e.target.value);
              setShelfID("");
            }}
          >
            {schemes.map((s) => (
              <option key={s.ShelfSchemeID} value={s.ShelfSchemeID}>
                {s.Name}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="book-sheet__edit-row">
        <Label>{messages.bookShelf}</Label>
        <select
          className="scheme-select"
          value={shelfID}
          disabled={busy}
          onChange={(e) => setShelfID(e.target.value)}
        >
          <option value="">{messages.bookPlacementNone}</option>
          {shelves.map((s) => (
            <option key={s.ShelfID} value={s.ShelfID}>
              {s.Name}
            </option>
          ))}
        </select>
      </div>
      {error ? <p className="book-sheet__inline-error">{error}</p> : null}
      <div className="book-sheet__placement-actions">
        <Button type="button" size="sm" disabled={busy} onClick={() => void save()}>
          {busy ? messages.bookMoving : messages.bookPlacementSave}
        </Button>
        {placement ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => void remove()}
          >
            {messages.bookPlacementRemove}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function BookDetailSheet({
  bookID,
  schemes,
  activeSchemeID,
  activeLibraryID,
  initialShelves,
  ownerLibraries,
  messages,
  onClose,
  onBookChanged,
}: {
  bookID: string;
  schemes: SchemeOption[];
  activeSchemeID: string;
  activeLibraryID: string;
  initialShelves: ShelfOption[];
  ownerLibraries: OwnerLibrary[];
  messages: Messages;
  onClose: () => void;
  onBookChanged?: (book: BookDetailView) => void;
}) {
  const titleId = useId();
  const [book, setBook] = useState<BookDetailView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [bibOpen, setBibOpen] = useState(true);
  const [readingOpen, setReadingOpen] = useState(true);
  const [placementsOpen, setPlacementsOpen] = useState(true);
  const [bibForm, setBibForm] = useState<BibForm | null>(null);
  const [readingForm, setReadingForm] = useState<ReadingForm | null>(null);
  const [savingBib, setSavingBib] = useState(false);
  const [savingReading, setSavingReading] = useState(false);
  const [bibError, setBibError] = useState<string | null>(null);
  const [readingError, setReadingError] = useState<string | null>(null);
  const [queueBusy, setQueueBusy] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);

  const placementsByLib = useMemo(() => {
    const map = new Map<string, BookPlacementView>();
    for (const p of book?.Placements ?? []) {
      map.set(p.LibraryID, p);
    }
    return map;
  }, [book?.Placements]);

  const currentShelfSummary = useMemo(() => {
    if (!book) return "";
    const active = placementsByLib.get(activeLibraryID);
    if (active?.ShelfName?.trim()) return active.ShelfName;
    if (book.ShelfName?.trim()) return book.ShelfName;
    return messages.bookShelfNone;
  }, [book, placementsByLib, activeLibraryID, messages.bookShelfNone]);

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
        setBibForm(toBibForm(data.book));
        setReadingForm(toReadingForm(data.book));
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

  const isDirty =
    !!book &&
    !!bibForm &&
    !!readingForm &&
    (JSON.stringify(bibForm) !== JSON.stringify(toBibForm(book)) ||
      JSON.stringify(readingForm) !== JSON.stringify(toReadingForm(book)));
  const dirtyRef = useRef(false);
  dirtyRef.current = isDirty;

  const requestClose = useCallback(() => {
    if (dirtyRef.current && !window.confirm(messages.bookDiscardConfirm)) {
      return;
    }
    onClose();
  }, [onClose, messages.bookDiscardConfirm]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") requestClose();
    }
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [requestClose]);

  function applyBook(next: BookDetailView) {
    setBook(next);
    setBibForm(toBibForm(next));
    setReadingForm(toReadingForm(next));
    onBookChanged?.(next);
  }

  async function saveBib() {
    if (!book || !bibForm) return;
    if (!bibForm.title.trim()) {
      setBibError(messages.bookTitleRequired);
      return;
    }
    if (!bibForm.author.trim()) {
      setBibError(messages.bookAuthorRequired);
      return;
    }
    setSavingBib(true);
    setBibError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(book.BookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: bibForm.title,
          titleFa: bibForm.title,
          titleEn: bibForm.titleEn,
          titleOriginal: bibForm.titleOriginal,
          author: bibForm.author,
          translator: bibForm.translator,
          publisher: bibForm.publisher,
          language: bibForm.isTranslation
            ? bibForm.contentLanguage
            : bibForm.originalLanguage,
          originalLanguage: bibForm.originalLanguage,
          sourceLanguage: bibForm.isTranslation
            ? bibForm.sourceLanguage
            : "",
          isTranslation: bibForm.isTranslation,
          publishYear: bibForm.publishYear,
          isbn: bibForm.isbn,
          editionNote: bibForm.editionNote,
          description: bibForm.description,
          workKind: bibForm.workKind,
          coverColor: bibForm.coverColor,
        }),
      });
      const data = (await res.json()) as {
        book?: BookDetailView;
        error?: string;
      };
      if (!res.ok || !data.book) {
        setBibError(
          data.error === "author_required"
            ? messages.bookAuthorRequired
            : messages.bookEditError,
        );
        return;
      }
      applyBook(data.book);
      onClose();
    } catch {
      setBibError(messages.bookEditError);
    } finally {
      setSavingBib(false);
    }
  }

  async function saveReading() {
    if (!book || !readingForm) return;
    if (
      readingForm.readingStartedAt &&
      readingForm.readingFinishedAt &&
      compareIsoDates(
        readingForm.readingFinishedAt,
        readingForm.readingStartedAt,
      ) < 0
    ) {
      setReadingError(messages.bookDatesInvalid);
      return;
    }
    setSavingReading(true);
    setReadingError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(book.BookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          readingStatus: readingForm.readingStatus,
          readingStartedAt:
            readingForm.readingStatus === "unread"
              ? ""
              : readingForm.readingStartedAt,
          readingFinishedAt:
            readingForm.readingStatus === "unread"
              ? ""
              : readingForm.readingFinishedAt,
          readingProgressPercent: readingForm.readingProgressPercent,
          readingNotes: readingForm.readingNotes,
          quotes: readingForm.quotes,
          userRating: normalizeRating(readingForm.userRating),
          characters: readingForm.charactersEnabled
            ? serializeBookCharacters(readingForm.charactersList)
            : "",
          plotSummary: readingForm.plotSummary,
          readerTakeaways: readingForm.readerTakeaways,
        }),
      });
      const data = (await res.json()) as {
        book?: BookDetailView;
        error?: string;
      };
      if (!res.ok || !data.book) {
        setReadingError(
          data.error === "invalid_reading_dates"
            ? messages.bookDatesInvalid
            : messages.bookEditError,
        );
        return;
      }
      applyBook(data.book);
      onClose();
    } catch {
      setReadingError(messages.bookEditError);
    } finally {
      setSavingReading(false);
    }
  }

  async function toggleQueue(
    field: "queue" | "purchaseQueue",
    on: boolean,
  ) {
    if (!book) return;
    setQueueBusy(true);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(book.BookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: on ? "add" : "remove" }),
      });
      const data = (await res.json()) as { book?: BookDetailView };
      if (res.ok && data.book) applyBook(data.book);
    } finally {
      setQueueBusy(false);
    }
  }

  async function uploadCover(file: File) {
    if (!book) return;
    setUploadingCover(true);
    setCoverError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch(
        `/api/books/${encodeURIComponent(book.BookID)}/cover`,
        { method: "POST", body },
      );
      if (!res.ok) {
        setCoverError(messages.bookSaveError);
        return;
      }
      const detailRes = await fetch(
        `/api/books/${encodeURIComponent(book.BookID)}`,
      );
      const detail = (await detailRes.json()) as { book?: BookDetailView };
      if (!detailRes.ok || !detail.book) {
        setCoverError(messages.bookSaveError);
        return;
      }
      applyBook(detail.book);
    } catch {
      setCoverError(messages.bookSaveError);
    } finally {
      setUploadingCover(false);
    }
  }

  const coverUrl = book?.CoverPath ? `/api/covers/${book.CoverPath}` : null;
  void schemes;
  void activeSchemeID;
  void initialShelves;

  return (
    <div className="book-sheet" role="presentation">
      <button
        type="button"
        className="book-sheet__backdrop"
        aria-label={messages.bookDetailClose}
        onClick={requestClose}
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
            onClick={requestClose}
          >
            <X size={18} strokeWidth={2} />
          </button>
        </header>

        {loading ? (
          <p className="book-sheet__status">{messages.bookDetailLoading}</p>
        ) : error || !book || !bibForm || !readingForm ? (
          <p className="book-sheet__status is-error">
            {error ?? messages.bookDetailError}
          </p>
        ) : (
          <div className="book-sheet__body">
            <div className="book-sheet__hero">
              <div
                className={cn(
                  "book-sheet__cover",
                  !coverUrl && coverFallbackClass(book),
                )}
                style={
                  !coverUrl && getCoverColor(book.CoverColor ?? bibForm.coverColor)
                    ? {
                        backgroundColor: getCoverColor(
                          book.CoverColor ?? bibForm.coverColor,
                        )!.hex,
                      }
                    : undefined
                }
              >
                {coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={coverUrl} alt="" />
                ) : (
                  <span aria-hidden>{book.Title.slice(0, 1)}</span>
                )}
                {editing ? (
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
                ) : null}
              </div>
              {editing ? (
                <CoverColorPicker
                  className="book-sheet__cover-colors"
                  value={bibForm.coverColor}
                  disabled={savingBib}
                  label={messages.bookCoverColor}
                  clearLabel={messages.bookCoverColorClear}
                  onChange={(coverColor) =>
                    setBibForm((f) => (f ? { ...f, coverColor } : f))
                  }
                />
              ) : null}
              {coverError ? (
                <p className="book-sheet__inline-error">{coverError}</p>
              ) : null}
              <div className="book-sheet__hero-text">
                <h2 id={titleId} className="book-sheet__title">
                  {book.Title}
                </h2>
                {book.Author &&
                !(book.People ?? []).some(
                  (p) => p.Role === "author" || p.Role === "poet",
                ) ? (
                  <p className="book-sheet__author">{book.Author}</p>
                ) : null}
                {(book.People && book.People.length > 0) ||
                book.PublisherInfo ||
                book.BookstoreInfo ? (
                  <ul className="book-sheet__credits">
                    {(book.People ?? []).map((person) => {
                      const photo = person.PhotoPath
                        ? `/api/covers/${person.PhotoPath}`
                        : null;
                      const role =
                        person.Role === "translator"
                          ? messages.bookTranslator
                          : person.Role === "poet"
                            ? messages.personKindPoet
                            : messages.bookAuthor;
                      return (
                        <li key={`${person.PersonID}:${person.Role}`}>
                          <a href="/people" className="book-sheet__credit-link">
                            <span
                              className={cn(
                                "book-sheet__credit-avatar",
                                !photo && "is-initial",
                              )}
                              aria-hidden
                            >
                              {photo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={photo} alt="" />
                              ) : (
                                person.Name.slice(0, 1)
                              )}
                            </span>
                            <span className="book-sheet__credit-body">
                              <span className="book-sheet__credit-name">
                                {person.Name}
                              </span>
                              <span className="book-sheet__credit-role">
                                {role}
                              </span>
                            </span>
                          </a>
                        </li>
                      );
                    })}
                    {book.PublisherInfo ? (
                      <li>
                        <span
                          className={cn(
                            "book-sheet__credit-avatar",
                            !book.PublisherInfo.PhotoPath && "is-initial",
                          )}
                          aria-hidden
                        >
                          {book.PublisherInfo.PhotoPath ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/api/covers/${book.PublisherInfo.PhotoPath}`}
                              alt=""
                            />
                          ) : (
                            book.PublisherInfo.Name.slice(0, 1)
                          )}
                        </span>
                        <span className="book-sheet__credit-body">
                          <span className="book-sheet__credit-name">
                            {book.PublisherInfo.Name}
                          </span>
                          <span className="book-sheet__credit-role">
                            {messages.bookPublisher}
                          </span>
                        </span>
                      </li>
                    ) : null}
                    {book.BookstoreInfo ? (
                      <li>
                        <span
                          className={cn(
                            "book-sheet__credit-avatar",
                            !book.BookstoreInfo.PhotoPath && "is-initial",
                          )}
                          aria-hidden
                        >
                          {book.BookstoreInfo.PhotoPath ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`/api/covers/${book.BookstoreInfo.PhotoPath}`}
                              alt=""
                            />
                          ) : (
                            book.BookstoreInfo.Name.slice(0, 1)
                          )}
                        </span>
                        <span className="book-sheet__credit-body">
                          <span className="book-sheet__credit-name">
                            {book.BookstoreInfo.Name}
                          </span>
                          <span className="book-sheet__credit-role">
                            {messages.bookBookstore}
                          </span>
                        </span>
                      </li>
                    ) : null}
                  </ul>
                ) : null}
                <p className="book-sheet__status-pill">
                  {statusLabel(book.ReadingStatus, messages)}
                </p>
                <p className="book-sheet__shelf-summary">
                  {messages.bookShelf}: {currentShelfSummary}
                </p>
              </div>
            </div>

            {!editing ? (
              <BookViewSummary book={book} messages={messages} />
            ) : null}

            {editing ? (
            <>
            <div className="book-sheet__section">
              <SectionToggle
                title={messages.bookDetailBibTitle}
                open={bibOpen}
                onToggle={() => setBibOpen((v) => !v)}
              />
              {bibOpen ? (
                <div className="book-sheet__section-body">
                  <div className="book-sheet__edit-grid">
                    <div className="book-sheet__edit-row">
                      <Label>{messages.bookTitleFa}</Label>
                      <Input
                        value={bibForm.title}
                        onChange={(e) =>
                          setBibForm((f) =>
                            f ? { ...f, title: e.target.value } : f,
                          )
                        }
                      />
                    </div>
                    <div className="book-sheet__edit-row">
                      <Label>{messages.bookTitleEn}</Label>
                      <Input
                        value={bibForm.titleEn}
                        dir="ltr"
                        onChange={(e) =>
                          setBibForm((f) =>
                            f ? { ...f, titleEn: e.target.value } : f,
                          )
                        }
                      />
                    </div>
                  </div>
                  <div className="book-sheet__edit-row">
                    <Label>{messages.bookTitleOriginal}</Label>
                    <Input
                      value={bibForm.titleOriginal}
                      onChange={(e) =>
                        setBibForm((f) =>
                          f ? { ...f, titleOriginal: e.target.value } : f,
                        )
                      }
                    />
                  </div>
                  <div className="book-sheet__edit-grid">
                    <div className="book-sheet__edit-row">
                      <Label>{messages.bookAuthor}</Label>
                      <Input
                        value={bibForm.author}
                        onChange={(e) =>
                          setBibForm((f) =>
                            f ? { ...f, author: e.target.value } : f,
                          )
                        }
                      />
                    </div>
                    <div className="book-sheet__edit-row">
                      <Label>{messages.bookTranslator}</Label>
                      <Input
                        value={bibForm.translator}
                        onChange={(e) =>
                          setBibForm((f) =>
                            f ? { ...f, translator: e.target.value } : f,
                          )
                        }
                      />
                    </div>
                  </div>
                  <div className="book-sheet__edit-grid">
                    <div className="book-sheet__edit-row">
                      <Label>{messages.bookPublisher}</Label>
                      <Input
                        value={bibForm.publisher}
                        onChange={(e) =>
                          setBibForm((f) =>
                            f ? { ...f, publisher: e.target.value } : f,
                          )
                        }
                      />
                    </div>
                    <div className="book-sheet__edit-row">
                      <Label>{messages.bookYear}</Label>
                      <Input
                        value={bibForm.publishYear}
                        onChange={(e) =>
                          setBibForm((f) =>
                            f ? { ...f, publishYear: e.target.value } : f,
                          )
                        }
                      />
                    </div>
                  </div>
                  <div className="book-sheet__edit-grid">
                    <div className="book-sheet__edit-row">
                      <Label>{messages.bookIsbn}</Label>
                      <Input
                        value={bibForm.isbn}
                        onChange={(e) =>
                          setBibForm((f) =>
                            f ? { ...f, isbn: e.target.value } : f,
                          )
                        }
                      />
                    </div>
                    <div className="book-sheet__edit-row book-sheet__edit-row--wide">
                      <BookLanguageFields
                        messages={messages}
                        disabled={savingBib}
                        values={{
                          isTranslation: bibForm.isTranslation,
                          originalLanguage: bibForm.originalLanguage,
                          sourceLanguage: bibForm.sourceLanguage,
                          contentLanguage: bibForm.contentLanguage,
                        }}
                        onChange={(next) =>
                          setBibForm((f) => (f ? { ...f, ...next } : f))
                        }
                      />
                    </div>
                  </div>
                  <div className="book-sheet__edit-row">
                    <Label>{messages.bookEdition}</Label>
                    <Input
                      value={bibForm.editionNote}
                      onChange={(e) =>
                        setBibForm((f) =>
                          f ? { ...f, editionNote: e.target.value } : f,
                        )
                      }
                    />
                  </div>
                  <div className="book-sheet__edit-row">
                    <Label>{messages.bookWorkKind}</Label>
                    <select
                      className="scheme-select"
                      value={bibForm.workKind}
                      onChange={(e) =>
                        setBibForm((f) =>
                          f ? { ...f, workKind: e.target.value } : f,
                        )
                      }
                    >
                      {BOOK_TYPES.filter(
                        (o) =>
                          ![
                            "poetry",
                            "play",
                            "screenplay",
                            "essay",
                          ].includes(o.value),
                      ).map((kind) => (
                        <option key={kind.value} value={kind.value}>
                          {workKindLabel(kind.value, messages)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="book-sheet__edit-row">
                    <Label>{messages.bookDescription}</Label>
                    <textarea
                      className="book-sheet__textarea"
                      rows={4}
                      value={bibForm.description}
                      onChange={(e) =>
                        setBibForm((f) =>
                          f ? { ...f, description: e.target.value } : f,
                        )
                      }
                    />
                  </div>
                  {book.EnrichmentSource.trim() ? (
                    <p className="book-sheet__source">
                      {messages.bookLookupSource}: {book.EnrichmentSource}
                    </p>
                  ) : null}
                  {bibError ? (
                    <p className="book-sheet__inline-error">{bibError}</p>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingBib}
                    onClick={() => void saveBib()}
                  >
                    {savingBib ? messages.bookSaving : messages.bookEditSave}
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="book-sheet__section">
              <SectionToggle
                title={messages.bookDetailReadingTitle}
                open={readingOpen}
                onToggle={() => setReadingOpen((v) => !v)}
              />
              {readingOpen ? (
                <div className="book-sheet__section-body">
                  <div className="book-sheet__edit-row">
                    <Label>{messages.bookReadingStatus}</Label>
                    <select
                      className="scheme-select"
                      value={readingForm.readingStatus}
                      onChange={(e) =>
                        setReadingForm((f) =>
                          f
                            ? {
                                ...f,
                                readingStatus: e.target
                                  .value as ReadingForm["readingStatus"],
                              }
                            : f,
                        )
                      }
                    >
                      {READING_STATUSES.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.labelFa}
                        </option>
                      ))}
                    </select>
                  </div>
                  {readingForm.readingStatus !== "unread" ? (
                    <div className="book-sheet__edit-row">
                      <Label>{messages.bookReadingStartedAt}</Label>
                      <JalaliDatePicker
                        value={readingForm.readingStartedAt}
                        onChange={(readingStartedAt) =>
                          setReadingForm((f) =>
                            f ? { ...f, readingStartedAt } : f,
                          )
                        }
                        placeholder={messages.bookDatePlaceholder}
                        clearLabel={messages.bookDateClear}
                      />
                    </div>
                  ) : null}
                  {readingForm.readingStatus === "read" ||
                  readingForm.readingStatus === "abandoned" ||
                  readingForm.readingStatus === "reading" ? (
                    <div className="book-sheet__edit-row">
                      <Label>{messages.bookReadingFinishedAt}</Label>
                      <JalaliDatePicker
                        value={readingForm.readingFinishedAt}
                        onChange={(readingFinishedAt) =>
                          setReadingForm((f) =>
                            f
                              ? {
                                  ...f,
                                  readingFinishedAt,
                                  readingStatus:
                                    readingFinishedAt &&
                                    f.readingStatus !== "abandoned"
                                      ? "read"
                                      : f.readingStatus,
                                  readingProgressPercent:
                                    readingFinishedAt &&
                                    f.readingStatus !== "abandoned"
                                      ? 100
                                      : f.readingProgressPercent,
                                }
                              : f,
                          )
                        }
                        placeholder={messages.bookDatePlaceholder}
                        clearLabel={messages.bookDateClear}
                      />
                    </div>
                  ) : null}
                  <div className="book-sheet__edit-row">
                    <Label>{messages.bookReadingProgress}</Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      dir="ltr"
                      value={readingForm.readingProgressPercent}
                      disabled={readingForm.readingStatus === "unread"}
                      onChange={(e) =>
                        setReadingForm((f) =>
                          f
                            ? {
                                ...f,
                                readingProgressPercent: Math.max(
                                  0,
                                  Math.min(100, Number(e.target.value) || 0),
                                ),
                              }
                            : f,
                        )
                      }
                    />
                  </div>
                  <div className="book-sheet__edit-row">
                    <Label>{messages.bookReadingNotes}</Label>
                    <textarea
                      className="book-sheet__textarea"
                      rows={3}
                      value={readingForm.readingNotes}
                      onChange={(e) =>
                        setReadingForm((f) =>
                          f ? { ...f, readingNotes: e.target.value } : f,
                        )
                      }
                    />
                  </div>
                  <div className="book-sheet__edit-row">
                    <Label>{messages.bookQuotes}</Label>
                    <textarea
                      className="book-sheet__textarea"
                      rows={3}
                      value={readingForm.quotes}
                      onChange={(e) =>
                        setReadingForm((f) =>
                          f ? { ...f, quotes: e.target.value } : f,
                        )
                      }
                    />
                  </div>
                  <label className="book-sheet__queue-toggle">
                    <input
                      type="checkbox"
                      disabled={queueBusy}
                      checked={book.QueuePriority !== null}
                      onChange={(e) =>
                        void toggleQueue("queue", e.target.checked)
                      }
                    />
                    {messages.bookDetailInQueue}
                  </label>
                  <label className="book-sheet__queue-toggle">
                    <input
                      type="checkbox"
                      disabled={queueBusy}
                      checked={book.PurchaseQueuePriority !== null}
                      onChange={(e) =>
                        void toggleQueue("purchaseQueue", e.target.checked)
                      }
                    />
                    {messages.bookDetailInPurchaseQueue}
                  </label>
                  <div className="book-sheet__edit-row book-sheet__edit-row--rating">
                    <Label>{messages.bookUserRating}</Label>
                    <BookRating
                      value={readingForm.userRating}
                      clearLabel={messages.bookUserRatingClear}
                      onChange={(userRating) =>
                        setReadingForm((f) =>
                          f ? { ...f, userRating } : f,
                        )
                      }
                    />
                  </div>
                  <label className="book-sheet__queue-toggle">
                    <input
                      type="checkbox"
                      checked={readingForm.charactersEnabled}
                      onChange={(e) =>
                        setReadingForm((f) =>
                          f
                            ? {
                                ...f,
                                charactersEnabled: e.target.checked,
                                charactersList: e.target.checked
                                  ? f.charactersList
                                  : [],
                              }
                            : f,
                        )
                      }
                    />
                    {messages.bookCharactersEnable}
                  </label>
                  {readingForm.charactersEnabled ? (
                    <div className="book-sheet__edit-row">
                      <Label>{messages.bookCharacters}</Label>
                      <BookCharactersEditor
                        value={readingForm.charactersList}
                        messages={messages}
                        disabled={savingReading}
                        onChange={(charactersList) =>
                          setReadingForm((f) =>
                            f ? { ...f, charactersList } : f,
                          )
                        }
                      />
                    </div>
                  ) : null}
                  <div className="book-sheet__edit-row">
                    <Label>{messages.bookPlotSummary}</Label>
                    <textarea
                      className="book-sheet__textarea"
                      rows={4}
                      value={readingForm.plotSummary}
                      onChange={(e) =>
                        setReadingForm((f) =>
                          f ? { ...f, plotSummary: e.target.value } : f,
                        )
                      }
                    />
                  </div>
                  <div className="book-sheet__edit-row">
                    <Label>{messages.bookReaderTakeaways}</Label>
                    <textarea
                      className="book-sheet__textarea"
                      rows={3}
                      value={readingForm.readerTakeaways}
                      onChange={(e) =>
                        setReadingForm((f) =>
                          f
                            ? { ...f, readerTakeaways: e.target.value }
                            : f,
                        )
                      }
                    />
                  </div>
                  {readingError ? (
                    <p className="book-sheet__inline-error">{readingError}</p>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingReading}
                    onClick={() => void saveReading()}
                  >
                    {savingReading
                      ? messages.bookSaving
                      : messages.bookEditSave}
                  </Button>
                </div>
              ) : null}
            </div>

            {ownerLibraries.length > 0 ? (
              <div className="book-sheet__section">
                <SectionToggle
                  title={messages.bookDetailPlacementsTitle}
                  open={placementsOpen}
                  onToggle={() => setPlacementsOpen((v) => !v)}
                />
                {placementsOpen ? (
                  <div className="book-sheet__placements">
                    {ownerLibraries.map((lib) => (
                      <PlacementRow
                        key={lib.LibraryID}
                        library={lib}
                        placement={placementsByLib.get(lib.LibraryID)}
                        messages={messages}
                        bookID={book.BookID}
                        onUpdated={applyBook}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            </>
            ) : null}

            <div className="book-sheet__footer">
              {editing ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setEditing(false)}
                >
                  {messages.bookEditBack}
                </Button>
              ) : (
                <Button type="button" onClick={() => setEditing(true)}>
                  {messages.bookEditAction}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}