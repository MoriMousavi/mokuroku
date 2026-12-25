"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BookLanguageFields } from "@/components/library/book-language-fields";
import { BookstoreSelect } from "@/components/library/bookstore-select";
import { CoverColorPicker } from "@/components/ui/cover-color-picker";
import { getCoverColor } from "@/lib/catalogs/cover-colors";
import { ImageSlot } from "@/components/ui/image-slot";
import { CollapsibleSection } from "@/components/ui/collapsible-section";
import { JalaliDatePicker } from "@/components/ui/jalali-date-picker";
import { CreatableSearchSelect } from "@/components/ui/creatable-search-select";
import { NamePicker } from "@/components/library/name-picker";
import { KeywordPicker } from "@/components/library/keyword-picker";
import {
  DurationField,
  TomanWords,
  TrimSizeField,
  todayIso,
  tomanToRial,
  useStorageOptions,
  GenreSelect,
} from "@/components/library/book-form-fields";
import { ChoiceSegment } from "@/components/ui/choice-segment";
import { GiftFromField } from "@/components/library/gift-from-field";
import type { KeywordRef } from "@/lib/keywords";
import { SubjectCategoryFields } from "@/components/library/subject-category-fields";
import { Plus, Trash2 } from "lucide-react";
import {
  BINDING_TYPES,
  BOOK_FORMATS,
  DEFAULT_PHYSICAL_CONDITION,
  PHYSICAL_CONDITIONS,
  READING_STATUSES,
  isDigitalFormat,
} from "@/lib/catalogs/book-catalogs";
import { compareIsoDates } from "@/lib/dates/jalali";
import type { Messages } from "@/lib/i18n";
import { DEFAULT_LANGUAGE_CODE } from "@/lib/languages";
import {
  formatMoneyAmount,
  parseMoneyAmount,
} from "@/lib/money";
import { normalizeRating } from "@/lib/rating";
import {
  type RelatedLink,
  serializeRelatedLinks,
} from "@/lib/catalogs/related-links";
import { cn } from "@/lib/utils";
import { BookRating } from "@/components/ui/book-rating";
import { HonorPicker, RatingWithHonor } from "@/components/ui/honor-picker";
import { BookTypeSelect } from "@/components/library/book-type-select";
type LibraryOption = {
  LibraryID: string;
  Name: string;
  IsDefault: boolean;
};

type SchemeOption = {
  ShelfSchemeID: string;
  Name: string;
  IsDefault: boolean;
  SchemeKind?: string;
};

const AUTO_SCHEME_KINDS = new Set(["author_auto", "publisher_auto"]);

type ShelfOption = { ShelfID: string; Name: string };

type Suggestion = {
  Title: string;
  Author: string;
  Publisher: string;
  Translator: string;
  ISBN: string;
  PublishYear: string;
  Language: string;
  Description: string;
  CoverURL: string;
  TitleOriginal?: string;
  PageCount?: string;
  OriginalLanguage?: string;
  Source: string;
  Confidence: number;
};

type SimilarItem = {
  BookID: string;
  Title: string;
  Author: string;
  Publisher: string;
  ISBN: string;
  EditionNote: string;
  PublishYear: string;
  ReadingStatus: string;
};

type ReadingStatusValue = (typeof READING_STATUSES)[number]["value"];
type UiStatus = ReadingStatusValue | "queued" | "reread";

const STATUS_CHIPS: Array<{ value: UiStatus; label: string }> = [
  { value: "queued", label: "در صف مطالعه" },
  { value: "reading", label: "در حال مطالعه" },
  { value: "read", label: "خوانده‌شده" },
  { value: "abandoned", label: "نیمه‌تمام" },
  { value: "paused", label: "متوقف" },
  { value: "reread", label: "بازخوانی" },
];

type FormState = {
  title: string;
  titleEn: string;
  titleOriginal: string;
  author: string;
  publisher: string;
  translator: string;
  isbn: string;
  publishYear: string;
  isTranslation: boolean;
  originalLanguage: string;
  sourceLanguage: string;
  contentLanguage: string;
  editionNote: string;
  description: string;
  bookTypeID: string;
  bookTypeTitle: string;
  mainCategoryID: string;
  subCategoryID: string;
  genreIDs: string[];
  keywords: KeywordRef[];
  printRun: string;
  editionNumber: string;
  volumeNumber: string;
  totalVolumes: string;
  isSetPrice: boolean;
  coverPriceText: string;
  purchasePriceText: string;
  bookFormat: string;
  bindingType: string;
  isSlipcase: boolean;
  trimSize: string;
  pageCount: string;
  chapterCount: string;
  isMultiVolume: boolean;
  durationHours: string;
  durationMins: string;
  acquiredDate: string;
  acquiredMode: "" | "today" | "past";
  isReread: boolean;
  pastReadings: Array<{ startedAt: string; finishedAt: string }>;
  isGift: boolean;
  giftFrom: string;
  bookstore: string;
  storageLocation: string;
  physicalCondition: string;
  personalNote: string;
  relatedLinks: RelatedLink[];
  plotSummary: string;
  readerTakeaways: string;
  readingStatus: ReadingStatusValue;
  readingStartedAt: string;
  readingFinishedAt: string;
  readingProgressPercent: number;
  readingNotes: string;
  quotes: string;
  userRating: number | null;
  masterpieceTier: string;
  addToQueue: boolean;
  addToPurchaseQueue: boolean;
  coverPath: string;
  coverColor: string;
  enrichmentSource: string;
};

type SchemePlacement = {
  schemeID: string;
  name: string;
  isDefault: boolean;
  enabled: boolean;
  shelfID: string;
  shelves: ShelfOption[];
  loadingShelves: boolean;
};

type LibPlacement = {
  schemes: SchemePlacement[];
  loading: boolean;
};

type OpenSections = {
  main: boolean;
  language: boolean;
  category: boolean;
  keywords: boolean;
  publish: boolean;
  physical: boolean;
  acquisition: boolean;
  reading: boolean;
  placement: boolean;
};

function libraryReturnHref(library: LibraryOption | undefined) {
  if (!library || library.IsDefault) return "/";
  return `/libraries/${library.LibraryID}`;
}

function moneyDisplay(text: string): string {
  const n = parseMoneyAmount(text);
  if (n === null) return text;
  return formatMoneyAmount(n, "fa");
}


export function AddBookForm({
  libraries,
  initialLibraryID,
  initialSchemeID,
  initialShelfID,
  initialSchemes,
  initialShelves,
  messages,
}: {
  libraries: LibraryOption[];
  initialLibraryID: string;
  initialSchemeID?: string;
  initialShelfID?: string;
  initialSchemes: SchemeOption[];
  initialShelves: ShelfOption[];
  messages: Messages;
}) {
  const router = useRouter();
  const libraryID = initialLibraryID;
  const { storageOptions } = useStorageOptions();
  const defaultStorageName =
    libraries.find((l) => l.IsDefault)?.Name ?? libraries[0]?.Name ?? "";
  const [placements, setPlacements] = useState<Record<string, LibPlacement>>(
    () => {
      const map: Record<string, LibPlacement> = {};
      for (const lib of libraries) {
        if (lib.LibraryID === initialLibraryID) {
          map[lib.LibraryID] = {
            loading: false,
            schemes: initialSchemes.map((s) => {
              const focusID =
                initialSchemeID ??
                initialSchemes.find((x) => x.IsDefault)?.ShelfSchemeID ??
                initialSchemes[0]?.ShelfSchemeID;
              const isFocus = s.ShelfSchemeID === focusID;
              const focusShelves = isFocus ? initialShelves : [];
              return {
                schemeID: s.ShelfSchemeID,
                name: s.Name,
                isDefault: !!s.IsDefault,
                enabled: isFocus || initialSchemes.length === 1,
                shelfID: isFocus
                  ? initialShelfID &&
                    focusShelves.some((x) => x.ShelfID === initialShelfID)
                    ? initialShelfID
                    : (focusShelves[0]?.ShelfID ?? "")
                  : "",
                shelves: focusShelves,
                loadingShelves: false,
              } satisfies SchemePlacement;
            }),
          };
        } else {
          map[lib.LibraryID] = { schemes: [], loading: false };
        }
      }
      return map;
    },
  );

  function blankForm(storage = defaultStorageName): FormState {
    return {
      title: "",
      titleEn: "",
      titleOriginal: "",
      author: "",
      publisher: "",
      translator: "",
      isbn: "",
      publishYear: "",
      isTranslation: false,
      originalLanguage: DEFAULT_LANGUAGE_CODE,
      sourceLanguage: "",
      contentLanguage: DEFAULT_LANGUAGE_CODE,
      editionNote: "1",
      description: "",
      bookTypeID: "",
      bookTypeTitle: "",
      mainCategoryID: "",
      subCategoryID: "",
      genreIDs: [],
      keywords: [],
      printRun: "1",
      editionNumber: "1",
      volumeNumber: "1",
      totalVolumes: "1",
      isSetPrice: false,
      coverPriceText: "",
      purchasePriceText: "",
      bookFormat: "print",
      bindingType: "paperback",
      isSlipcase: false,
      trimSize: "roghei",
      pageCount: "",
      chapterCount: "",
      isMultiVolume: false,
      durationHours: "",
      durationMins: "",
      acquiredDate: "",
      acquiredMode: "",
      isReread: false,
      pastReadings: [],
      isGift: false,
      giftFrom: "",
      bookstore: "",
      storageLocation: storage,
      physicalCondition: DEFAULT_PHYSICAL_CONDITION,
      personalNote: "",
      relatedLinks: [],
      plotSummary: "",
      readerTakeaways: "",
      readingStatus: "unread",
      readingStartedAt: "",
      readingFinishedAt: "",
      readingProgressPercent: 0,
      readingNotes: "",
      quotes: "",
      userRating: null,
      masterpieceTier: "",
      addToQueue: false,
      addToPurchaseQueue: false,
      coverPath: "",
      coverColor: "",
      enrichmentSource: "",
    };
  }

  const [form, setForm] = useState<FormState>(() => blankForm());
  const [open, setOpen] = useState<OpenSections>({
    main: true,
    language: false,
    category: false,
    keywords: false,
    publish: false,
    physical: false,
    acquisition: false,
    reading: true,
    placement: false,
  });
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [similar, setSimilar] = useState<SimilarItem[]>([]);
  const [ackSimilar, setAckSimilar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{
    bookID: string;
    title: string;
    queued: boolean;
    purchaseQueued: boolean;
  } | null>(null);
  const [queueBusy, setQueueBusy] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState("main");

  const selectedLibrary = libraries.find((l) => l.LibraryID === libraryID);
  const returnHref = libraryReturnHref(selectedLibrary);

  function patch(partial: Partial<FormState>) {
    setForm((prev) => ({ ...prev, ...partial }));
    setAckSimilar(false);
  }

  function toggleSection(key: keyof OpenSections) {
    setOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function patchLib(
    libID: string,
    updater: (prev: LibPlacement) => LibPlacement,
  ) {
    setPlacements((prev) => ({
      ...prev,
      [libID]: updater(prev[libID] ?? { schemes: [], loading: false }),
    }));
  }

  function patchScheme(
    libID: string,
    schemeID: string,
    partial: Partial<SchemePlacement>,
  ) {
    patchLib(libID, (lib) => ({
      ...lib,
      schemes: lib.schemes.map((s) =>
        s.schemeID === schemeID ? { ...s, ...partial } : s,
      ),
    }));
  }

  async function loadShelvesForScheme(libID: string, schemeID: string) {
    patchScheme(libID, schemeID, { loadingShelves: true });
    try {
      const res = await fetch(`/api/schemes/${schemeID}/shelves`);
      const data = (await res.json()) as { shelves?: ShelfOption[] };
      const nextShelves = res.ok ? (data.shelves ?? []) : [];
      const defaultShelfID = nextShelves[0]?.ShelfID ?? "";
      patchLib(libID, (lib) => ({
        ...lib,
        schemes: lib.schemes.map((s) => {
          if (s.schemeID !== schemeID) return s;
          const keep =
            s.shelfID && nextShelves.some((x) => x.ShelfID === s.shelfID)
              ? s.shelfID
              : defaultShelfID;
          return {
            ...s,
            shelves: nextShelves,
            shelfID: keep,
            loadingShelves: false,
          };
        }),
      }));
    } catch {
      patchScheme(libID, schemeID, { loadingShelves: false });
    }
  }

  async function ensureLibrarySchemes(libID: string) {
    const row = placements[libID];
    if (row && row.schemes.length > 0) {
      for (const s of row.schemes) {
        if (s.shelves.length === 0) {
          void loadShelvesForScheme(libID, s.schemeID);
        }
      }
      return;
    }
    patchLib(libID, (lib) => ({ ...lib, loading: true }));
    try {
      const res = await fetch(`/api/libraries/${libID}/schemes`);
      const data = (await res.json()) as { schemes?: SchemeOption[] };
      const list = res.ok
        ? (data.schemes ?? []).filter(
            (s) => !AUTO_SCHEME_KINDS.has(s.SchemeKind ?? ""),
          )
        : [];
      const schemes: SchemePlacement[] = list.map((s) => ({
        schemeID: s.ShelfSchemeID,
        name: s.Name,
        isDefault: !!s.IsDefault,
        enabled: !!s.IsDefault || list.length === 1,
        shelfID: "",
        shelves: [],
        loadingShelves: false,
      }));
      patchLib(libID, () => ({ schemes, loading: false }));
      for (const s of schemes) {
        void loadShelvesForScheme(libID, s.schemeID);
      }
    } catch {
      patchLib(libID, (lib) => ({ ...lib, loading: false }));
    }
  }

  useEffect(() => {
    for (const lib of libraries) {
      void ensureLibrarySchemes(lib.LibraryID);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const home = placements[initialLibraryID];
    if (!home) return;
    for (const s of home.schemes) {
      if (s.shelves.length === 0 && !s.loadingShelves) {
        void loadShelvesForScheme(initialLibraryID, s.schemeID);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const title = form.title.trim();
    const isbn = form.isbn.trim();
    const author = form.author.trim();
    const timer = window.setTimeout(() => {
      if (title.length < 2 && isbn.length < 10) {
        setSimilar([]);
        return;
      }
      const params = new URLSearchParams({
        libraryId: libraryID,
        title,
      });
      if (author) params.set("author", author);
      if (isbn) params.set("isbn", isbn);
      void fetch(`/api/books/similar?${params}`)
        .then(async (res) => {
          const data = (await res.json()) as { items?: SimilarItem[] };
          if (res.ok) setSimilar(data.items ?? []);
        })
        .catch(() => setSimilar([]));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [form.title, form.author, form.isbn, libraryID]);

  const blockedBySimilar = similar.length > 0 && !ackSimilar;

  const coverPreview = useMemo(() => {
    if (form.coverPath) return `/api/covers/${form.coverPath}`;
    return null;
  }, [form.coverPath]);
  const coverPalette = getCoverColor(form.coverColor);

  const showStartDate =
    form.readingStatus === "reading" ||
    form.readingStatus === "read" ||
    form.readingStatus === "paused" ||
    form.readingStatus === "abandoned";
  const uiStatus: UiStatus | "" =
    form.readingStatus === "unread"
      ? form.addToQueue
        ? "queued"
        : ""
      : form.readingStatus === "reading" && form.isReread
        ? "reread"
        : form.readingStatus;

  function setUiStatus(next: UiStatus) {
    if (next === uiStatus) {
      setReadingStatus("unread");
      patch({ addToQueue: false, isReread: false });
      return;
    }
    if (next === "queued") {
      setReadingStatus("unread");
      patch({ addToQueue: true, isReread: false });
      return;
    }
    if (next === "reread") {
      setReadingStatus("reading");
      setForm((prev) => ({
        ...prev,
        isReread: true,
        addToQueue: false,
        pastReadings:
          prev.pastReadings.length === 0
            ? [{ startedAt: "", finishedAt: "" }]
            : prev.pastReadings,
        readingStartedAt: prev.readingStartedAt || todayIso(),
      }));
      return;
    }
    setReadingStatus(next);
    const extra: Partial<FormState> = {};
    if (form.isReread && next !== "reading") extra.isReread = false;
    if ((next === "reading" || next === "read") && !form.readingStartedAt) {
      extra.readingStartedAt = todayIso();
    }
    if (next === "read" && !form.readingFinishedAt) {
      extra.readingFinishedAt = todayIso();
    }
    if (Object.keys(extra).length > 0) {
      setForm((prev) => ({ ...prev, ...extra }));
    }
  }
  const showEndDate =
    form.readingStatus === "read" ||
    form.readingStatus === "abandoned" ||
    Boolean(form.readingFinishedAt);

  const skipAutoLookup = useRef("");

  async function runLookup(auto = false) {
    if (!auto) {
      setError(null);
      setHint(null);
    }
    const q = form.title.trim() || form.isbn.trim() || form.author.trim();
    if (q.length < 2) {
      if (!auto) setError(messages.bookTitleRequired);
      return;
    }
    setLookingUp(true);
    try {
      const res = await fetch(`/api/books/lookup?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as {
        suggestions?: Suggestion[];
        error?: string;
      };
      if (!res.ok) {
        if (!auto) setError(messages.bookLookupError);
        return;
      }
      const list = data.suggestions ?? [];
      setSuggestions(list);
      if (list.length === 0 && !auto) setHint(messages.bookLookupEmpty);
    } catch {
      if (!auto) setError(messages.bookLookupError);
    } finally {
      setLookingUp(false);
    }
  }

  useEffect(() => {
    const title = form.title.trim();
    if (title.length < 3 || title === skipAutoLookup.current) return;
    const timer = window.setTimeout(() => {
      skipAutoLookup.current = title;
      void runLookup(true);
    }, 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.title]);

  function sourceLabel(source: string) {
    if (source.startsWith("wikipedia")) return messages.bookLookupSourceWikipedia;
    if (source === "openlibrary") return "Open Library";
    if (source === "google_books") return "Google Books";
    return source;
  }

  async function applySuggestion(item: Suggestion) {
    skipAutoLookup.current = (item.Title || "").trim();
    setForm((prev) => ({
      ...prev,
      title: item.Title || prev.title,
      author: item.Author || prev.author,
      publisher: item.Publisher || prev.publisher,
      translator: item.Translator || prev.translator,
      isbn: item.ISBN || prev.isbn,
      publishYear: item.PublishYear || prev.publishYear,
      contentLanguage:
        item.Language || prev.contentLanguage || DEFAULT_LANGUAGE_CODE,
      description: item.Description || prev.description,
      titleOriginal: item.TitleOriginal || prev.titleOriginal,
      pageCount: item.PageCount || prev.pageCount,
      isTranslation: item.Translator ? true : prev.isTranslation,
      originalLanguage: item.OriginalLanguage || prev.originalLanguage,
      enrichmentSource: item.Source,
    }));
    setHint(messages.bookEnrichedHint);
    setAckSimilar(false);
    if (item.CoverURL && !form.coverPath) {
      try {
        const res = await fetch("/api/books/lookup/cover-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: item.CoverURL }),
        });
        const data = (await res.json()) as { coverPath?: string };
        if (res.ok && data.coverPath) {
          setForm((prev) => ({ ...prev, coverPath: data.coverPath! }));
        } else {
          setHint(messages.bookLookupCoverFailed);
        }
      } catch {
        setHint(messages.bookLookupCoverFailed);
      }
    }
  }

  async function onCoverSelected(file: File | null) {
    if (!file) return;
    setError(null);
    setHint(null);
    setDetecting(true);
    try {
      const body = new FormData();
      body.set("cover", file);
      const res = await fetch("/api/books/lookup/cover", {
        method: "POST",
        body,
      });
      const data = (await res.json()) as {
        coverPath?: string;
        vision?: boolean;
        suggestion?: Suggestion;
        suggestions?: Suggestion[];
        error?: string;
      };
      if (!res.ok || !data.coverPath) {
        setError(messages.bookSaveError);
        return;
      }
      setForm((prev) => ({ ...prev, coverPath: data.coverPath! }));
      if (data.vision && data.suggestion) {
        void applySuggestion(data.suggestion);
        setSuggestions(data.suggestions ?? [data.suggestion]);
        setHint(messages.bookEnrichedHint);
      } else {
        setHint(messages.bookCoverVisionOff);
      }
    } catch {
      setError(messages.bookLookupError);
    } finally {
      setDetecting(false);
    }
  }

  function setReadingStatus(status: ReadingStatusValue) {
    const next: Partial<FormState> = { readingStatus: status };
    if (status === "unread") {
      next.readingStartedAt = "";
      next.readingFinishedAt = "";
      next.readingProgressPercent = 0;
    } else if (status === "reading") {
      next.readingFinishedAt = "";
      if (form.readingProgressPercent === 100) next.readingProgressPercent = 1;
    } else if (status === "read") {
      next.readingProgressPercent = 100;
    }
    patch(next);
  }

  function setFinishedDate(iso: string) {
    const next: Partial<FormState> = { readingFinishedAt: iso };
    if (
      iso &&
      form.readingStatus !== "abandoned" &&
      form.readingStatus !== "read"
    ) {
      next.readingStatus = "read";
      next.readingProgressPercent = 100;
    }
    patch(next);
  }

  const isAudio = form.bookFormat === "audiobook";
  const durationMinutes = (() => {
    const h = parseMoneyAmount(form.durationHours) ?? 0;
    const m = parseMoneyAmount(form.durationMins) ?? 0;
    const total = h * 60 + m;
    return total > 0 ? total : null;
  })();

  function setMultiVolume(on: boolean) {
    patch({
      isMultiVolume: on,
      volumeNumber: on ? form.volumeNumber || "1" : "",
      totalVolumes: on ? form.totalVolumes || "1" : "",
      isSetPrice: on ? form.isSetPrice : false,
    });
  }

  function setAcquiredMode(mode: "today" | "past") {
    patch({
      acquiredMode: mode,
      acquiredDate: mode === "today" ? todayIso() : "",
    });
  }

  function setReread(on: boolean) {
    patch({
      isReread: on,
      pastReadings:
        on && form.pastReadings.length === 0
          ? [{ startedAt: "", finishedAt: "" }]
          : form.pastReadings,
    });
  }

  function patchPastReading(
    index: number,
    next: Partial<{ startedAt: string; finishedAt: string }>,
  ) {
    patch({
      pastReadings: form.pastReadings.map((r, i) => {
        if (i !== index) return r;
        const merged = { ...r, ...next };
        if (next.startedAt && !merged.finishedAt) {
          merged.finishedAt = todayIso();
        }
        return merged;
      }),
    });
  }

  async function save(andAdd = false) {
    setError(null);
    if (!form.title.trim() || !form.author.trim()) {
      setOpen((prev) => ({ ...prev, main: true }));
    }
    if (!form.title.trim()) {
      setError(messages.bookTitleRequired);
      return;
    }
    if (!form.author.trim()) {
      setError(messages.bookAuthorRequired);
      return;
    }
    if (
      form.readingStartedAt &&
      form.readingFinishedAt &&
      compareIsoDates(form.readingFinishedAt, form.readingStartedAt) < 0
    ) {
      setError(messages.bookDatesInvalid);
      setOpen((prev) => ({ ...prev, reading: true }));
      return;
    }
    const badPast = form.isReread
      ? form.pastReadings.find(
          (r) =>
            r.startedAt &&
            r.finishedAt &&
            compareIsoDates(r.finishedAt, r.startedAt) < 0,
        )
      : undefined;
    if (badPast) {
      setError(messages.bookDatesInvalid);
      setOpen((prev) => ({ ...prev, reading: true }));
      return;
    }
    if (blockedBySimilar) return;
    setBusy(true);
    try {
      const res = await fetch("/api/books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          libraryID,
          title: form.title,
          titleFa: form.title,
          titleEn: form.titleEn,
          titleOriginal: form.titleOriginal,
          author: form.author,
          publisher: form.publisher,
          translator: form.isTranslation ? form.translator : form.translator,
          isbn: form.isbn,
          publishYear: form.publishYear,
          language: form.isTranslation
            ? form.contentLanguage
            : form.originalLanguage,
          originalLanguage: form.originalLanguage,
          sourceLanguage: form.isTranslation ? form.sourceLanguage : "",
          isTranslation: form.isTranslation,
          editionNote: form.editionNote,
          description: form.description,
          bookTypeID: form.bookTypeID || undefined,
          mainCategoryID: form.mainCategoryID || null,
          subCategoryID: form.subCategoryID || null,
          genreIDs: form.genreIDs,
          keywordIDs: form.keywords.map((k) => k.KeywordID),
          printRun: form.printRun,
          editionNumber: form.editionNumber,
          volumeNumber: form.isMultiVolume ? form.volumeNumber || "1" : "",
          totalVolumes: form.isMultiVolume ? form.totalVolumes || "1" : "",
          createAllVolumes: form.isMultiVolume,
          isSetPrice: form.isMultiVolume && form.isSetPrice,
          coverPriceAmount: tomanToRial(form.coverPriceText),
          purchasePriceAmount: form.isGift
            ? null
            : tomanToRial(form.purchasePriceText),
          bookFormat: form.bookFormat,
          bindingType: isDigitalFormat(form.bookFormat) ? "" : form.bindingType,
          isSlipcase: isDigitalFormat(form.bookFormat) ? false : form.isSlipcase,
          trimSize: isDigitalFormat(form.bookFormat) ? "" : form.trimSize,
          pageCount: isAudio ? null : parseMoneyAmount(form.pageCount),
          chapterCount: parseMoneyAmount(form.chapterCount),
          durationMinutes: isAudio ? durationMinutes : null,
          acquiredDate: form.acquiredDate,
          pastReadings: form.isReread
            ? form.pastReadings.filter((r) => r.startedAt || r.finishedAt)
            : [],
          bookstore: form.isGift ? "" : form.bookstore,
          isGift: form.isGift,
          giftFrom: form.isGift ? form.giftFrom : "",
          storageLocation: form.storageLocation,
          physicalCondition: form.physicalCondition,
          personalNote: form.personalNote,
          relatedLinks: serializeRelatedLinks(form.relatedLinks),
          plotSummary: form.plotSummary,
          readerTakeaways: form.readerTakeaways,
          readingStatus: form.readingStatus,
          readingStartedAt:
            form.readingStatus === "unread" ? "" : form.readingStartedAt,
          readingFinishedAt:
            form.readingStatus === "unread" ? "" : form.readingFinishedAt,
          readingProgressPercent: form.readingProgressPercent,
          readingNotes: form.readingNotes,
          quotes: form.quotes,
          userRating: normalizeRating(form.userRating),
          masterpieceTier: form.masterpieceTier || "",
          coverPath: form.coverPath || null,
          coverColor: form.coverColor,
          enrichmentSource: form.enrichmentSource,
          shelfID: (() => {
            const home = placements[libraryID];
            // Explicit empty shelfID = unshelved (queue / list only).
            const picked = home?.schemes.find((s) => s.enabled);
            if (!picked) return null;
            if (picked.shelfID === "") return null;
            return picked.shelfID || picked.shelves[0]?.ShelfID || null;
          })(),
          placements: libraries.flatMap((lib) => {
            const row = placements[lib.LibraryID];
            const enabled = (row?.schemes ?? []).filter((s) => s.enabled);
            const rows: Array<{
              libraryID: string;
              shelfID: string | null;
              schemeID: string | null;
            }> =
              enabled.length === 0
                ? form.addToPurchaseQueue || form.addToQueue
                  ? [
                      {
                        libraryID: lib.LibraryID,
                        shelfID: null,
                        schemeID: null,
                      },
                    ]
                  : lib.LibraryID === libraryID
                    ? [
                        {
                          libraryID: lib.LibraryID,
                          shelfID: null,
                          schemeID: null,
                        },
                      ]
                    : []
                : enabled.map((s) => ({
                    libraryID: lib.LibraryID,
                    shelfID:
                      s.shelfID === ""
                        ? null
                        : s.shelfID || s.shelves[0]?.ShelfID || null,
                    schemeID: s.schemeID,
                  }));
            return rows;
          }),
          addToQueue: form.addToQueue,
          addToPurchaseQueue: form.addToPurchaseQueue,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        if (data.error === "author_required") {
          setError(messages.bookAuthorRequired);
        } else if (data.error === "invalid_reading_dates") {
          setError(messages.bookDatesInvalid);
        } else {
          setError(messages.bookSaveError);
        }
        return;
      }
      const created = (await res.json().catch(() => ({}))) as {
        book?: { BookID?: string; Title?: string };
      };
      if (andAdd) {
        setForm(blankForm(form.storageLocation || defaultStorageName));
        setSuggestions([]);
        setSimilar([]);
        setAckSimilar(false);
        setHint(null);
        setSaved(null);
      } else {
        setSaved({
          bookID: created.book?.BookID ?? "",
          title: created.book?.Title ?? form.title.trim(),
          queued: form.addToQueue,
          purchaseQueued: form.addToPurchaseQueue,
        });
      }
      router.refresh();
    } catch {
      setError(messages.bookSaveError);
    } finally {
      setBusy(false);
    }
  }

  const digitalFormat = isDigitalFormat(form.bookFormat);
  const progressFields: Array<{ active: boolean; filled: boolean }> = [
    { active: true, filled: Boolean(form.title.trim()) },
    { active: true, filled: Boolean(form.author.trim()) },
    { active: true, filled: Boolean(form.titleEn.trim()) },
    { active: true, filled: Boolean(form.titleOriginal.trim()) },
    { active: true, filled: Boolean(form.description.trim()) },
    { active: true, filled: Boolean(form.coverPath || form.coverColor) },
    { active: true, filled: Boolean(form.originalLanguage) },
    { active: form.isTranslation, filled: Boolean(form.sourceLanguage.trim()) },
    { active: form.isTranslation, filled: Boolean(form.contentLanguage.trim()) },
    { active: form.isTranslation, filled: Boolean(form.translator.trim()) },
    { active: true, filled: Boolean(form.mainCategoryID) },
    { active: true, filled: Boolean(form.subCategoryID) },
    { active: true, filled: form.genreIDs.length > 0 },
    { active: true, filled: form.keywords.length > 0 },
    { active: true, filled: Boolean(form.publisher.trim()) },
    { active: true, filled: Boolean(form.publishYear.trim()) },
    { active: true, filled: Boolean(form.isbn.trim()) },
    { active: true, filled: Boolean(form.printRun.trim()) },
    { active: true, filled: Boolean(form.editionNumber.trim() || form.editionNote.trim()) },
    { active: form.isMultiVolume, filled: Boolean(form.volumeNumber.trim()) },
    { active: form.isMultiVolume, filled: Boolean(form.totalVolumes.trim()) },
    { active: true, filled: form.bookFormat !== "print" },
    { active: !digitalFormat, filled: form.bindingType !== "paperback" },
    { active: !digitalFormat, filled: Boolean(form.trimSize.trim()) },
    {
      active: form.bookFormat === "audiobook",
      filled: Boolean(durationMinutes && durationMinutes > 0),
    },
    {
      active: form.bookFormat !== "audiobook",
      filled: Boolean(form.pageCount.trim()),
    },
    { active: true, filled: Boolean(form.chapterCount.trim()) },
    { active: true, filled: Boolean(form.coverPriceText.trim()) },
    { active: !form.isGift, filled: Boolean(form.purchasePriceText.trim()) },
    { active: !form.isGift, filled: Boolean(form.bookstore.trim()) },
    { active: form.isGift, filled: Boolean(form.giftFrom.trim()) },
    { active: true, filled: Boolean(form.acquiredDate.trim()) },
    {
      active: true,
      filled: Boolean(
        form.storageLocation.trim() &&
          form.storageLocation.trim() !== defaultStorageName,
      ),
    },
    {
      active: true,
      filled: form.physicalCondition !== DEFAULT_PHYSICAL_CONDITION,
    },
    { active: true, filled: Boolean(form.personalNote.trim()) },
    { active: true, filled: form.readingStatus !== "unread" },
    { active: true, filled: form.userRating != null },
    { active: true, filled: Boolean(form.readingNotes.trim()) },
    { active: true, filled: Boolean(form.quotes.trim()) },
    { active: true, filled: Boolean(form.plotSummary.trim()) },
    { active: true, filled: Boolean(form.readerTakeaways.trim()) },
    { active: true, filled: form.addToQueue || form.addToPurchaseQueue },
  ];
  const activeProgress = progressFields.filter((f) => f.active);
  const progressPct =
    activeProgress.length === 0
      ? 0
      : Math.round(
          (activeProgress.filter((f) => f.filled).length / activeProgress.length) *
            100,
        );

  const sectionComplete = {
    main: Boolean(form.title.trim() && form.author.trim()),
    language:
      form.isTranslation ||
      form.originalLanguage !== DEFAULT_LANGUAGE_CODE ||
      Boolean(form.sourceLanguage.trim()),
    category:
      Boolean(form.mainCategoryID && form.subCategoryID) ||
      form.genreIDs.length > 0,
    keywords: form.keywords.length > 0,
    publish: Boolean(
      form.publisher.trim() ||
        form.publishYear.trim() ||
        form.isbn.trim() ||
        (form.isTranslation && form.translator.trim()) ||
        form.printRun.trim() ||
        form.editionNumber.trim() ||
        form.editionNote.trim() ||
        form.volumeNumber.trim() ||
        form.totalVolumes.trim(),
    ),
    placement: Object.values(placements).some((p) =>
      p.schemes.some((s) => s.enabled),
    ),
    physical: Boolean(
      form.pageCount.trim() ||
        durationMinutes ||
        form.trimSize ||
        form.bookFormat !== "print" ||
        form.bindingType !== "paperback",
    ),
    acquisition: Boolean(
      form.acquiredDate ||
        form.coverPriceText.trim() ||
        form.purchasePriceText.trim() ||
        form.bookstore.trim() ||
        form.isGift ||
        form.giftFrom.trim() ||
        (form.storageLocation.trim() &&
          form.storageLocation.trim() !== defaultStorageName) ||
        form.physicalCondition !== DEFAULT_PHYSICAL_CONDITION ||
        form.personalNote.trim(),
    ),
    reading:
      form.readingStatus !== "unread" ||
      Boolean(
        form.readingNotes.trim() ||
          form.quotes.trim() ||
          form.plotSummary.trim() ||
          form.readerTakeaways.trim() ||
          form.userRating != null,
      ),
  };

  const navItems = [
    { id: "main", label: messages.sectionMain },
    { id: "language", label: messages.sectionLanguage },
    { id: "category", label: messages.sectionCategory },
    { id: "keywords", label: messages.sectionKeywords },
    { id: "publish", label: messages.sectionPublish },
    { id: "physical", label: messages.sectionPhysical },
    { id: "acquisition", label: messages.sectionAcquisition },
    { id: "reading", label: messages.sectionReading },
    { id: "placement", label: messages.bookPlacementTitle },
  ] as const;

  function scrollToSection(id: string) {
    setActiveNav(id);
    const el = document.getElementById(`sec-${id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (
      id === "main" ||
      id === "language" ||
      id === "category" ||
      id === "keywords" ||
      id === "publish" ||
      id === "physical" ||
      id === "acquisition" ||
      id === "reading" ||
      id === "placement"
    ) {
      setOpen((prev) => ({ ...prev, [id]: true }));
    }
  }

  async function addSavedToQueue(kind: "reading" | "purchase") {
    if (!saved?.bookID) return;
    setQueueBusy(true);
    setQueueError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(saved.bookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          kind === "reading" ? { queue: "add" } : { purchaseQueue: "add" },
        ),
      });
      if (!res.ok) throw new Error("failed");
      setSaved((prev) =>
        prev
          ? kind === "reading"
            ? { ...prev, queued: true }
            : { ...prev, purchaseQueued: true }
          : prev,
      );
      router.refresh();
    } catch {
      setQueueError("افزودن به صف انجام نشد. دوباره تلاش کنید.");
    } finally {
      setQueueBusy(false);
    }
  }

  const previewTitle = form.title.trim() || messages.addBookPreviewEmpty;
  const previewWorkKind = form.bookTypeTitle;

  if (saved) {
    const volumeLabel = form.isMultiVolume
      ? [form.volumeNumber, form.totalVolumes].filter(Boolean).join(" از ")
      : "";
    const shelfLabels = Object.entries(placements)
      .flatMap(([libID, lib]) => {
        const libName =
          libraries.find((l) => l.LibraryID === libID)?.Name ?? "";
        return lib.schemes
          .filter((s) => s.enabled && s.shelfID)
          .map((s) => {
            const shelfName =
              s.shelves.find((x) => x.ShelfID === s.shelfID)?.Name ?? "";
            return [libName, shelfName].filter(Boolean).join(" · ");
          });
      })
      .filter(Boolean);
    const reviewRows: Array<{ label: string; value: string }> = [
      { label: messages.bookTitle, value: form.title.trim() || saved.title },
      { label: messages.bookAuthor, value: form.author.trim() },
      { label: messages.bookPublisher, value: form.publisher.trim() },
      { label: "جلد", value: volumeLabel },
      {
        label: messages.bookCoverPrice,
        value: form.coverPriceText.trim()
          ? `${moneyDisplay(form.coverPriceText)} تومان`
          : "",
      },
      {
        label: form.isGift
          ? messages.bookAcquisitionGift
          : messages.bookPurchasePrice,
        value: form.isGift
          ? form.giftFrom.trim()
          : form.purchasePriceText.trim()
            ? `${moneyDisplay(form.purchasePriceText)} تومان`
            : "",
      },
      {
        label: messages.bookShelf,
        value: shelfLabels.join("؛ "),
      },
    ].filter((row) => row.value);

    return (
      <div className="add-book">
        <section className="add-book__saved surface-panel" aria-live="polite">
          <h2 className="add-book__saved-title">
            «{saved.title}» {messages.createReviewSaved}
          </h2>
          {reviewRows.length > 0 ? (
            <dl className="add-book__saved-review">
              {reviewRows.map((row) => (
                <div key={row.label} className="add-book__saved-review-row">
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <ul className="add-book__saved-queues">
            <li>
              {saved.queued ? (
                <>
                  <span>در صف مطالعه است.</span>
                  <Link href="/reading" className="add-book__saved-link">
                    رفتن به صف مطالعه
                  </Link>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={queueBusy || !saved.bookID}
                  onClick={() => void addSavedToQueue("reading")}
                >
                  افزودن به صف مطالعه
                </Button>
              )}
            </li>
            <li>
              {saved.purchaseQueued ? (
                <>
                  <span>در صف خرید است.</span>
                  <Link href="/reading" className="add-book__saved-link">
                    رفتن به صف خرید
                  </Link>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={queueBusy || !saved.bookID}
                  onClick={() => void addSavedToQueue("purchase")}
                >
                  افزودن به صف خرید
                </Button>
              )}
            </li>
          </ul>
          {queueError ? <p className="add-book__error">{queueError}</p> : null}
          <div className="add-book__saved-actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSaved(null)}
            >
              {messages.bookEdit}
            </Button>
            <Button type="button" onClick={() => router.push(returnHref)}>
              بازگشت به کتابخانه
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => window.location.assign("/books/new")}
            >
              {messages.saveAndAdd}
            </Button>
          </div>
        </section>
      </div>
    );
  }
  return (
    <div className="add-book">
      <section
        className="add-book__import surface-panel"
        aria-label={messages.addBookImportLabel}
      >
        <div className="add-book__toolbar" role="group">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={lookingUp || busy}
            onClick={() => void runLookup(false)}
          >
            {lookingUp ? messages.bookLookingUp : messages.bookLookup}
          </Button>
          <label className="add-book__cover-btn">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              capture="environment"
              className="sr-only"
              disabled={detecting || busy}
              onChange={(e) =>
                void onCoverSelected(e.target.files?.[0] ?? null)
              }
            />
            <span>
              {detecting
                ? messages.bookCoverDetecting
                : messages.bookCoverDetect}
            </span>
          </label>
        </div>

        {hint ? <p className="add-book__hint">{hint}</p> : null}

        {suggestions.length > 0 ? (
          <div className="add-book__suggestions">
            {suggestions.map((item, index) => (
              <button
                key={`${item.Source}-${item.Title}-${index}`}
                type="button"
                className="add-book__suggestion"
                onClick={() => void applySuggestion(item)}
              >
                <span className="add-book__suggestion-cover" aria-hidden>
                  {item.CoverURL ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.CoverURL} alt="" />
                  ) : (
                    <span>{messages.addBookCoverPlaceholder}</span>
                  )}
                </span>
                <span className="add-book__suggestion-copy">
                  <span className="add-book__suggestion-title type-book-title">
                    {item.Title}
                  </span>
                  {item.TitleOriginal ? (
                    <span className="add-book__suggestion-orig" dir="auto">
                      {item.TitleOriginal}
                    </span>
                  ) : null}
                  <span className="add-book__suggestion-meta">
                    {[
                      item.Author,
                      item.Translator ? `ترجمهٔ ${item.Translator}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="add-book__suggestion-facts">
                    {item.Publisher ? (
                      <span className="add-book__fact is-publisher">{item.Publisher}</span>
                    ) : null}
                    {item.PublishYear ? (
                      <span className="add-book__fact">{item.PublishYear}</span>
                    ) : null}
                    {item.PageCount ? (
                      <span className="add-book__fact">{item.PageCount} صفحه</span>
                    ) : null}
                    {item.ISBN ? (
                      <span className="add-book__fact" dir="ltr">
                        ISBN {item.ISBN}
                      </span>
                    ) : null}
                  </span>
                  <span className="add-book__suggestion-source">
                    {messages.bookLookupSource}: {sourceLabel(item.Source)}
                  </span>
                </span>
                <span className="add-book__suggestion-apply">
                  {messages.bookLookupApply}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </section>

      <div className="add-book__workspace">
        <div className="add-book__main">
          <nav
            className="add-book__nav"
            aria-label={messages.addBookNavLabel}
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cn(
                  "add-book__nav-btn",
                  activeNav === item.id && "is-active",
                )}
                onClick={() => scrollToSection(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <section className="add-book__panel surface-panel">
            {similar.length > 0 ? (
              <div className="add-book__similar" role="status">
                <p className="add-book__similar-title">
                  {messages.bookSimilarTitle}
                </p>
                <p className="add-book__similar-hint">
                  {messages.bookSimilarHint}
                </p>
                <ul className="add-book__similar-list">
                  {similar.map((item) => (
                    <li key={item.BookID}>
                      <strong className="type-book-title">{item.Title}</strong>
                      <span>
                        {[
                          item.Author,
                          item.Publisher,
                          item.EditionNote,
                          item.ISBN,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </li>
                  ))}
                </ul>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAckSimilar(true)}
                >
                  {messages.bookSimilarContinue}
                </Button>
              </div>
            ) : null}

            <fieldset className="save-lock" disabled={busy}>
            <CollapsibleSection
              id="sec-main"
              title={messages.sectionMain}
              open={open.main}
              onToggle={() => toggleSection("main")}
              complete={sectionComplete.main}
            >

              <div className="add-book__hero-fields">
                <div className="add-book__field add-book__field--title">
                  <Label htmlFor="book-title-fa">
                    {messages.bookTitleFa}
                    <span className="add-book__req" aria-hidden>
                      *
                    </span>
                  </Label>
                  <Input
                    id="book-title-fa"
                    className="add-book__title-input"
                    value={form.title}
                    maxLength={300}
                    onChange={(e) => patch({ title: e.target.value })}
                    autoFocus
                  />
                </div>

                <div
                  className="add-book__cover-slot"
                  style={
                    !coverPreview && coverPalette
                      ? { ["--cover-fill" as string]: coverPalette.hex }
                      : undefined
                  }
                >
                  <Label>{messages.bookCoverUpload}</Label>
                  <ImageSlot
                    className={cn(
                      "add-book__cover-drop",
                      !coverPreview && coverPalette && "has-color",
                    )}
                    src={coverPreview}
                    disabled={detecting || busy}
                    busy={detecting}
                    busyLabel={messages.bookCoverDetecting}
                    emptyLabel={messages.bookCoverEmpty}
                    changeLabel={
                      form.coverPath
                        ? messages.bookCoverChange
                        : messages.bookCoverEmpty
                    }
                    onFile={(file) => void onCoverSelected(file)}
                  />
                  <CoverColorPicker
                    className="add-book__cover-colors"
                    value={form.coverColor}
                    disabled={busy}
                    label={messages.bookCoverColor}
                    clearLabel={messages.bookCoverColorClear}
                    onChange={(coverColor) => patch({ coverColor })}
                  />
                  {form.coverPath ? (
                    <span className="add-book__cover-saved">
                      {messages.bookCoverSaved}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="add-book__grid">
                <div className="add-book__field">
                  <Label htmlFor="book-title-en">{messages.bookTitleEn}</Label>
                  <Input
                    id="book-title-en"
                    value={form.titleEn}
                    maxLength={300}
                    onChange={(e) => patch({ titleEn: e.target.value })}
                    dir="ltr"
                  />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-title-original">
                    {messages.bookTitleOriginal}
                  </Label>
                  <Input
                    id="book-title-original"
                    value={form.titleOriginal}
                    maxLength={300}
                    onChange={(e) =>
                      patch({ titleOriginal: e.target.value })
                    }
                  />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-author">
                    {messages.bookAuthor}
                    <span className="add-book__req" aria-hidden>
                      *
                    </span>
                  </Label>
                  <NamePicker
                    id="book-author"
                    source="people"
                    multiple
                    value={form.author}
                    disabled={busy}
                    placeholder="جستجو در اشخاص یا افزودن…"
                    onChange={(author) => patch({ author })}
                  />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-work-kind">{messages.bookWorkKind}</Label>
                  <BookTypeSelect
                    id="book-work-kind"
                    value={form.bookTypeID}
                    disabled={busy}
                    placeholder={messages.bookWorkKindPlaceholder}
                    searchPlaceholder={messages.bookWorkKindSearch}
                    emptyLabel={messages.bookWorkKindEmpty}
                    onChange={(bookTypeID, meta) =>
                      patch({
                        bookTypeID,
                        bookTypeTitle: meta?.title ?? "",
                      })
                    }
                  />
                </div>
                <div className="add-book__field add-book__field--wide">
                  <Label htmlFor="book-description">
                    {messages.bookDescription}
                  </Label>
                  <textarea
                    id="book-description"
                    className="add-book__textarea"
                    rows={3}
                    value={form.description}
                    maxLength={4000}
                    onChange={(e) => patch({ description: e.target.value })}
                  />
                </div>
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              id="sec-language"
              title={messages.sectionLanguage}
              open={open.language}
              onToggle={() => toggleSection("language")}
              complete={sectionComplete.language}
            >
              <BookLanguageFields
                messages={messages}
                disabled={busy}
                values={{
                  isTranslation: form.isTranslation,
                  originalLanguage: form.originalLanguage,
                  sourceLanguage: form.sourceLanguage,
                  contentLanguage: form.contentLanguage,
                  translator: form.translator,
                }}
                onChange={(next) => patch(next)}
              />
            </CollapsibleSection>

            <CollapsibleSection
              id="sec-category"
              title={messages.sectionCategory}
              open={open.category}
              onToggle={() => toggleSection("category")}
              complete={sectionComplete.category}
            >
              <SubjectCategoryFields
                messages={messages}
                disabled={busy}
                mainCategoryID={form.mainCategoryID}
                subCategoryID={form.subCategoryID}
                onChange={(next) => patch(next)}
              />
              <div className="add-book__grid" style={{ marginTop: "0.75rem" }}>
                <div className="add-book__field add-book__field--wide">
                  <Label>{messages.bookGenres}</Label>
                  <GenreSelect
                    id="book-genres"
                    values={form.genreIDs}
                    onChange={(genreIDs) => patch({ genreIDs })}
                    disabled={busy}
                  />
                </div>
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              id="sec-keywords"
              title={messages.sectionKeywords}
              open={open.keywords}
              onToggle={() => toggleSection("keywords")}
              complete={sectionComplete.keywords}
            >
              <p className="add-book__section-hint">{messages.bookKeywordsHint}</p>
              <KeywordPicker
                id="book-keywords"
                values={form.keywords}
                disabled={busy}
                onChange={(keywords) => patch({ keywords })}
              />
            </CollapsibleSection>

            <CollapsibleSection
              id="sec-publish"
              title={messages.sectionPublish}
              open={open.publish}
              onToggle={() => toggleSection("publish")}
              complete={sectionComplete.publish}
            >
              <div className="add-book__grid">
                <div className="add-book__field">
                  <Label htmlFor="book-publisher">
                    {messages.bookPublisher}
                  </Label>
                  <NamePicker
                    id="book-publisher"
                    source="publishers"
                    value={form.publisher}
                    disabled={busy}
                    placeholder="جستجو در ناشران یا افزودن…"
                    onChange={(publisher) => patch({ publisher })}
                  />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-year">{messages.bookYear}</Label>
                  <Input
                    id="book-year"
                    value={form.publishYear}
                    maxLength={12}
                    onChange={(e) => patch({ publishYear: e.target.value })}
                  />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-isbn">{messages.bookIsbn}</Label>
                  <Input
                    id="book-isbn"
                    value={form.isbn}
                    maxLength={32}
                    dir="ltr"
                    onChange={(e) => patch({ isbn: e.target.value })}
                  />
                </div>
              </div>
              <div className="add-book__grid add-book__grid--compact">
                <div className="add-book__field">
                  <Label htmlFor="book-print-run">
                    {messages.bookPrintRun}
                  </Label>
                  <Input
                    id="book-print-run"
                    value={form.printRun}
                    maxLength={40}
                    inputMode="numeric"
                    onChange={(e) => patch({ printRun: e.target.value })}
                  />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-edition-num">
                    {messages.bookEditionNumber}
                  </Label>
                  <Input
                    id="book-edition-num"
                    value={form.editionNumber}
                    maxLength={40}
                    inputMode="numeric"
                    onChange={(e) =>
                      patch({ editionNumber: e.target.value })
                    }
                  />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-edition">{messages.bookEdition}</Label>
                  <Input
                    id="book-edition"
                    value={form.editionNote}
                    maxLength={300}
                    onChange={(e) => patch({ editionNote: e.target.value })}
                  />
                </div>
                <div className="add-book__field add-book__field--check">
                  <label className="add-book__check">
                    <input
                      type="checkbox"
                      checked={form.isMultiVolume}
                      disabled={busy}
                      onChange={(e) => setMultiVolume(e.target.checked)}
                    />
                    <span>چندجلدی</span>
                  </label>
                </div>
                {form.isMultiVolume ? (
                  <>
                    <div className="add-book__field">
                      <Label htmlFor="book-vol">
                        {messages.bookVolumeNumber}
                      </Label>
                      <Input
                        id="book-vol"
                        value={form.volumeNumber}
                        maxLength={40}
                        inputMode="numeric"
                        onChange={(e) =>
                          patch({ volumeNumber: e.target.value })
                        }
                      />
                    </div>
                    <div className="add-book__field">
                      <Label htmlFor="book-vols">
                        {messages.bookTotalVolumes}
                      </Label>
                      <Input
                        id="book-vols"
                        value={form.totalVolumes}
                        maxLength={40}
                        inputMode="numeric"
                        onChange={(e) =>
                          patch({ totalVolumes: e.target.value })
                        }
                      />
                    </div>
                    <div className="add-book__field add-book__field--check">
                      <label className="add-book__check">
                        <input
                          type="checkbox"
                          checked={form.isSetPrice}
                          disabled={busy}
                          onChange={(e) =>
                            patch({ isSetPrice: e.target.checked })
                          }
                        />
                        <span>{messages.bookSetPrice}</span>
                      </label>
                      <p className="book-lang__hint">{messages.bookSetPriceHint}</p>
                    </div>
                  </>
                ) : null}
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              id="sec-physical"
              title={messages.sectionPhysical}
              open={open.physical}
              onToggle={() => toggleSection("physical")}
              complete={sectionComplete.physical}
            >
              <div className="add-book__grid">
                <div className="add-book__field">
                  <Label id="book-format-label">{messages.bookFormat}</Label>
                  <ChoiceSegment
                    value={form.bookFormat}
                    labelledBy="book-format-label"
                    disabled={busy}
                    options={BOOK_FORMATS.map((o) => ({
                      value: o.value,
                      label: o.labelFa,
                    }))}
                    onChange={(bookFormat) => patch({ bookFormat })}
                  />
                </div>
                {!isDigitalFormat(form.bookFormat) ? (
                  <>
                    <div className="add-book__field">
                      <Label id="book-binding-label">
                        {messages.bookBinding}
                      </Label>
                      <ChoiceSegment
                        value={form.bindingType}
                        labelledBy="book-binding-label"
                        disabled={busy}
                        options={BINDING_TYPES.map((o) => ({
                          value: o.value,
                          label: o.labelFa,
                        }))}
                        onChange={(bindingType) => patch({ bindingType })}
                      />
                    </div>
                    <div className="add-book__field add-book__field--check">
                      <label className="add-book__check">
                        <input
                          type="checkbox"
                          checked={form.isSlipcase}
                          disabled={busy}
                          onChange={(e) =>
                            patch({ isSlipcase: e.target.checked })
                          }
                        />
                        <span>{messages.bookSlipcase}</span>
                      </label>
                    </div>
                    <TrimSizeField
                      id="book-trim"
                      label={messages.bookTrimSize}
                      value={form.trimSize}
                      disabled={busy}
                      onChange={(trimSize) => patch({ trimSize })}
                    />
                  </>
                ) : null}
                {isAudio ? (
                  <DurationField
                    idPrefix="book-duration"
                    hours={form.durationHours}
                    mins={form.durationMins}
                    onChange={({ hours, mins }) =>
                      patch({ durationHours: hours, durationMins: mins })
                    }
                  />
                ) : (
                  <div className="add-book__field">
                    <Label htmlFor="book-pages">{messages.bookPageCount}</Label>
                    <Input
                      id="book-pages"
                      value={form.pageCount}
                      inputMode="numeric"
                      dir="ltr"
                      onChange={(e) => patch({ pageCount: e.target.value })}
                    />
                  </div>
                )}
                <div className="add-book__field">
                  <Label htmlFor="book-chapters">{messages.bookChapterCount}</Label>
                  <Input
                    id="book-chapters"
                    value={form.chapterCount}
                    inputMode="numeric"
                    dir="ltr"
                    onChange={(e) => patch({ chapterCount: e.target.value })}
                  />
                </div>
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              id="sec-acquisition"
              title={messages.sectionAcquisition}
              open={open.acquisition}
              onToggle={() => toggleSection("acquisition")}
              complete={sectionComplete.acquisition}
            >
              <div className="add-book__grid">
                <div className="add-book__field add-book__field--wide">
                  <Label id="book-acq-mode-label">
                    {messages.bookAcquisitionMode}
                  </Label>
                  <div
                    className="scheme-segment add-book__acq-mode"
                    role="radiogroup"
                    aria-labelledby="book-acq-mode-label"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={!form.isGift}
                      className={
                        !form.isGift
                          ? "scheme-segment__item is-active"
                          : "scheme-segment__item"
                      }
                      disabled={busy}
                      onClick={() =>
                        patch({
                          isGift: false,
                          giftFrom: "",
                        })
                      }
                    >
                      {messages.bookAcquisitionPurchase}
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={form.isGift}
                      className={
                        form.isGift
                          ? "scheme-segment__item is-active"
                          : "scheme-segment__item"
                      }
                      disabled={busy}
                      onClick={() =>
                        patch({
                          isGift: true,
                          purchasePriceText: "",
                          bookstore: "",
                        })
                      }
                    >
                      {messages.bookAcquisitionGift}
                    </button>
                  </div>
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-cover-price">
                    {messages.bookCoverPrice}
                  </Label>
                  <div className="add-book__money-row">
                    <Input
                      id="book-cover-price"
                      value={form.coverPriceText}
                      inputMode="numeric"
                      dir="ltr"
                      onChange={(e) =>
                        patch({ coverPriceText: e.target.value })
                      }
                      onBlur={() =>
                        patch({
                          coverPriceText: moneyDisplay(form.coverPriceText),
                        })
                      }
                    />
                    <span className="add-book__money-unit" aria-hidden>
                      تومان
                    </span>
                  </div>
                  <TomanWords text={form.coverPriceText} />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-buy-price">
                    {messages.bookPurchasePrice}
                  </Label>
                  <div className="add-book__money-row">
                    <Input
                      id="book-buy-price"
                      value={form.purchasePriceText}
                      inputMode="numeric"
                      dir="ltr"
                      disabled={busy || form.isGift}
                      onChange={(e) =>
                        patch({ purchasePriceText: e.target.value })
                      }
                      onBlur={() =>
                        patch({
                          purchasePriceText: moneyDisplay(
                            form.purchasePriceText,
                          ),
                        })
                      }
                    />
                    <span className="add-book__money-unit" aria-hidden>
                      تومان
                    </span>
                  </div>
                  {!form.isGift ? (
                    <TomanWords text={form.purchasePriceText} />
                  ) : null}
                </div>
                <div className="add-book__field">
                  <Label id="book-acq-date-label">
                    {messages.bookAcquiredDate}
                  </Label>
                  <div
                    className="scheme-segment add-book__acq-mode"
                    role="radiogroup"
                    aria-labelledby="book-acq-date-label"
                  >
                    {(
                      [
                        ["past", form.isGift ? "قدیمی" : "خرید قدیمی"],
                        ["today", form.isGift ? "امروز" : "خرید روز جاری"],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        role="radio"
                        aria-checked={form.acquiredMode === mode}
                        className={
                          form.acquiredMode === mode
                            ? "scheme-segment__item is-active"
                            : "scheme-segment__item"
                        }
                        disabled={busy}
                        onClick={() => setAcquiredMode(mode)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {form.acquiredMode === "past" ? (
                    <JalaliDatePicker
                      value={form.acquiredDate}
                      onChange={(acquiredDate) => patch({ acquiredDate })}
                      disabled={busy}
                      placeholder={messages.bookDatePlaceholder}
                      clearLabel={messages.bookDateClear}
                    />
                  ) : form.acquiredMode === "today" ? (
                    <JalaliDatePicker
                      value={form.acquiredDate}
                      onChange={(acquiredDate) => patch({ acquiredDate })}
                      disabled
                      placeholder={messages.bookDatePlaceholder}
                      clearLabel={messages.bookDateClear}
                    />
                  ) : null}
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-bookstore">
                    {messages.bookBookstore}
                  </Label>
                  <BookstoreSelect
                    id="book-bookstore"
                    value={form.bookstore}
                    disabled={busy || form.isGift}
                    messages={messages}
                    onChange={(bookstore) => patch({ bookstore })}
                  />
                </div>
                {form.isGift ? (
                  <GiftFromField
                    id="book-gift-from"
                    value={form.giftFrom}
                    disabled={busy}
                    messages={messages}
                    onChange={(giftFrom) => patch({ giftFrom })}
                  />
                ) : null}
                <div className="add-book__field">
                  <Label htmlFor="book-storage">
                    {messages.bookStorageLocation}
                  </Label>
                  <CreatableSearchSelect
                    id="book-storage"
                    value={form.storageLocation}
                    options={storageOptions}
                    disabled={busy}
                    placeholder="انتخاب کتابخانه یا محل نگهداری…"
                    searchPlaceholder="جستجو یا نوشتن محل تازه…"
                    emptyLabel="موردی نیست؛ بنویسید تا اضافه شود."
                    addLabel={(q) => `افزودن «${q}»`}
                    onChange={(storageLocation) => patch({ storageLocation })}
                  />
                </div>
                <div className="add-book__field">
                  <Label id="book-condition-label">
                    {messages.bookPhysicalCondition}
                  </Label>
                  <ChoiceSegment
                    value={form.physicalCondition}
                    labelledBy="book-condition-label"
                    disabled={busy}
                    options={PHYSICAL_CONDITIONS.map((o) => ({
                      value: o.value,
                      label: o.labelFa,
                    }))}
                    onChange={(physicalCondition) =>
                      patch({ physicalCondition })
                    }
                  />
                </div>
                <div className="add-book__field add-book__field--wide">
                  <Label htmlFor="book-personal-note">
                    {messages.bookPersonalNote}
                  </Label>
                  <textarea
                    id="book-personal-note"
                    className="add-book__textarea"
                    rows={3}
                    value={form.personalNote}
                    maxLength={8000}
                    onChange={(e) =>
                      patch({ personalNote: e.target.value })
                    }
                  />
                </div>
                <div className="add-book__field add-book__field--wide">
                  <Label>{messages.personRelatedLinks}</Label>
                  <div className="person-form__links">
                    {form.relatedLinks.map((link, index) => (
                      <div key={index} className="person-form__link-row">
                        <Input
                          value={link.Label}
                          disabled={busy}
                          placeholder={messages.personLinkLabel}
                          onChange={(e) =>
                            patch({
                              relatedLinks: form.relatedLinks.map((l, i) =>
                                i === index
                                  ? { ...l, Label: e.target.value }
                                  : l,
                              ),
                            })
                          }
                        />
                        <Input
                          value={link.Url}
                          disabled={busy}
                          dir="ltr"
                          placeholder={messages.personLinkUrl}
                          onChange={(e) =>
                            patch({
                              relatedLinks: form.relatedLinks.map((l, i) =>
                                i === index
                                  ? { ...l, Url: e.target.value }
                                  : l,
                              ),
                            })
                          }
                        />
                        <button
                          type="button"
                          className="directory-card__text-btn is-danger"
                          disabled={busy}
                          onClick={() =>
                            patch({
                              relatedLinks: form.relatedLinks.filter(
                                (_, i) => i !== index,
                              ),
                            })
                          }
                        >
                          {messages.personLinkRemove}
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="directory-card__text-btn"
                      disabled={busy || form.relatedLinks.length >= 20}
                      onClick={() =>
                        patch({
                          relatedLinks: [
                            ...form.relatedLinks,
                            { Label: "", Url: "" },
                          ],
                        })
                      }
                    >
                      {messages.personLinkAdd}
                    </button>
                  </div>
                </div>
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              id="sec-reading"
              title={messages.sectionReading}
              open={open.reading}
              onToggle={() => toggleSection("reading")}
              complete={sectionComplete.reading}
            >
              <div className="add-book__grid">
                <div className="add-book__field add-book__field--wide">
                  <Label id="book-status-label">
                    {messages.bookReadingStatus}
                  </Label>
                  <div
                    className="study-status"
                    role="radiogroup"
                    aria-labelledby="book-status-label"
                  >
                    {STATUS_CHIPS.map((s) => {
                      const active = uiStatus === s.value;
                      return (
                        <button
                          key={s.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={busy}
                          className={cn(
                            "study-status__chip",
                            active && "is-active",
                          )}
                          onClick={() => setUiStatus(s.value)}
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {form.readingStatus === "reading" ||
                form.readingStatus === "paused" ||
                form.readingStatus === "abandoned" ? (
                  <div className="add-book__field">
                    <Label htmlFor="book-progress">
                      {messages.bookReadingProgress}
                    </Label>
                    <Input
                      id="book-progress"
                      type="number"
                      min={0}
                      max={100}
                      dir="ltr"
                      value={form.readingProgressPercent}
                      onChange={(e) =>
                        patch({
                          readingProgressPercent: Math.max(
                            0,
                            Math.min(100, Number(e.target.value) || 0),
                          ),
                        })
                      }
                    />
                  </div>
                ) : null}
                {showStartDate ? (
                  <div className="add-book__field">
                    <Label>{messages.bookReadingStartedAt}</Label>
                    <JalaliDatePicker
                      value={form.readingStartedAt}
                      onChange={(readingStartedAt) =>
                        patch({
                          readingStartedAt,
                          ...(readingStartedAt &&
                          compareIsoDates(todayIso(), readingStartedAt) >= 0
                            ? { readingFinishedAt: todayIso() }
                            : {}),
                        })
                      }
                      disabled={busy}
                      placeholder={messages.bookDatePlaceholder}
                      clearLabel={messages.bookDateClear}
                    />
                  </div>
                ) : null}
                {showEndDate ? (                  <div className="add-book__field">
                    <Label>{messages.bookReadingFinishedAt}</Label>
                    <JalaliDatePicker
                      value={form.readingFinishedAt}
                      onChange={setFinishedDate}
                      disabled={busy || form.readingStatus === "unread"}
                      placeholder={messages.bookDatePlaceholder}
                      clearLabel={messages.bookDateClear}
                    />
                  </div>
                ) : null}
                <div className="add-book__field add-book__field--wide">
                  <label className="add-book__check">
                    <input
                      type="checkbox"
                      checked={form.isReread}
                      disabled={busy}
                      onChange={(e) => setReread(e.target.checked)}
                    />
                    <span>بازخوانی (این کتاب را قبلاً هم خوانده‌ام)</span>
                  </label>
                  {form.isReread ? (
                    <ol className="add-book__readings">
                      {form.pastReadings.map((r, i) => (
                        <li key={i} className="add-book__reading">
                          <span className="add-book__reading-no">
                            خوانش {(i + 1).toLocaleString("fa-IR")}
                          </span>
                          <JalaliDatePicker
                            value={r.startedAt}
                            onChange={(startedAt) =>
                              patchPastReading(i, { startedAt })
                            }
                            disabled={busy}
                            placeholder="تاریخ شروع"
                            clearLabel={messages.bookDateClear}
                          />
                          <JalaliDatePicker
                            value={r.finishedAt}
                            onChange={(finishedAt) =>
                              patchPastReading(i, { finishedAt })
                            }
                            disabled={busy}
                            placeholder="تاریخ پایان"
                            clearLabel={messages.bookDateClear}
                          />
                          <button
                            type="button"
                            className="add-book__reading-del"
                            aria-label="حذف این خوانش"
                            disabled={busy}
                            onClick={() =>
                              patch({
                                pastReadings: form.pastReadings.filter(
                                  (_, j) => j !== i,
                                ),
                              })
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        </li>
                      ))}
                      <li>
                        <button
                          type="button"
                          className="add-book__reading-add"
                          disabled={busy || form.pastReadings.length >= 20}
                          onClick={() =>
                            patch({
                              pastReadings: [
                                ...form.pastReadings,
                                { startedAt: "", finishedAt: "" },
                              ],
                            })
                          }
                        >
                          <Plus size={15} /> افزودن خوانش دیگر
                        </button>
                      </li>
                    </ol>
                  ) : null}
                </div>
                <div className="add-book__field add-book__field--wide">
                  <Label>{messages.bookUserRating}</Label>
                  <RatingWithHonor
                    honor={
                      <HonorPicker
                        title={messages.bookHonorTitle}
                        value={form.masterpieceTier}
                        scoreLabel={messages.bookHonorScore}
                        goldLabel={messages.bookHonorGold}
                        silverLabel={messages.bookHonorSilver}
                        bronzeLabel={messages.bookHonorBronze}
                        disabled={busy}
                        onChange={(masterpieceTier) =>
                          patch({ masterpieceTier })
                        }
                      />
                    }
                  >
                    <BookRating
                      value={form.userRating}
                      disabled={busy}
                      clearLabel={messages.bookUserRatingClear}
                      onChange={(userRating) => patch({ userRating })}
                    />
                  </RatingWithHonor>
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-reading-notes">
                    {messages.bookReadingNotes}
                  </Label>
                  <textarea
                    id="book-reading-notes"
                    className="add-book__textarea"
                    rows={3}
                    value={form.readingNotes}
                    maxLength={8000}
                    onChange={(e) => patch({ readingNotes: e.target.value })}
                  />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-quotes">{messages.bookQuotes}</Label>
                  <textarea
                    id="book-quotes"
                    className="add-book__textarea"
                    rows={3}
                    value={form.quotes}
                    maxLength={8000}
                    onChange={(e) => patch({ quotes: e.target.value })}
                  />
                </div>
                <div className="add-book__field add-book__field--wide">
                  <Label htmlFor="book-plot">{messages.bookPlotSummary}</Label>
                  <textarea
                    id="book-plot"
                    className="add-book__textarea"
                    rows={3}
                    value={form.plotSummary}
                    maxLength={8000}
                    onChange={(e) => patch({ plotSummary: e.target.value })}
                  />
                </div>
                <div className="add-book__field add-book__field--wide">
                  <Label htmlFor="book-takeaways">
                    {messages.bookReaderTakeaways}
                  </Label>
                  <textarea
                    id="book-takeaways"
                    className="add-book__textarea"
                    rows={3}
                    value={form.readerTakeaways}
                    maxLength={8000}
                    onChange={(e) =>
                      patch({ readerTakeaways: e.target.value })
                    }
                  />
                </div>
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              id="sec-placement"
              title={messages.bookPlacementTitle}
              open={open.placement}
              onToggle={() => toggleSection("placement")}
              complete={Object.values(placements).some((p) =>
                p.schemes.some((s) => s.enabled),
              )}
            >
              <p className="add-book__placement-hint">
                {messages.bookPlacementHint}
              </p>

              <ul className="add-book__lib-list">
                {libraries.map((lib) => {
                  const row = placements[lib.LibraryID];
                  const schemes = row?.schemes ?? [];
                  const loading = row?.loading ?? false;
                  return (
                    <li key={lib.LibraryID} className="add-book__lib-row">
                      <p className="add-book__lib-name">
                        {lib.Name}
                        {lib.IsDefault
                          ? ` (${messages.defaultBadge})`
                          : ""}
                      </p>
                      {loading && schemes.length === 0 ? (
                        <p className="add-book__placement-loading">…</p>
                      ) : null}
                      <ul className="add-book__scheme-list">
                        {schemes.map((scheme) => (
                          <li
                            key={scheme.schemeID}
                            className={cn(
                              "add-book__scheme-row",
                              scheme.enabled && "is-enabled",
                            )}
                          >
                            <label className="add-book__scheme-check">
                              <input
                                type="checkbox"
                                checked={scheme.enabled}
                                disabled={busy}
                                onChange={(e) => {
                                  const enabled = e.target.checked;
                                  patchScheme(
                                    lib.LibraryID,
                                    scheme.schemeID,
                                    { enabled },
                                  );
                                  if (
                                    enabled &&
                                    scheme.shelves.length === 0 &&
                                    !scheme.loadingShelves
                                  ) {
                                    void loadShelvesForScheme(
                                      lib.LibraryID,
                                      scheme.schemeID,
                                    );
                                  }
                                }}
                              />
                              <span>
                                {scheme.name}
                                {scheme.isDefault
                                  ? ` (${messages.defaultBadge})`
                                  : ""}
                              </span>
                            </label>
                            <div className="add-book__field">
                              <Label
                                htmlFor={`shelf-${lib.LibraryID}-${scheme.schemeID}`}
                                className="sr-only"
                              >
                                {messages.bookShelf}
                              </Label>
                              <select
                                id={`shelf-${lib.LibraryID}-${scheme.schemeID}`}
                                className="scheme-select"
                                value={scheme.shelfID}
                                disabled={
                                  busy ||
                                  !scheme.enabled ||
                                  scheme.loadingShelves
                                }
                                onFocus={() => {
                                  if (scheme.shelves.length === 0) {
                                    void loadShelvesForScheme(
                                      lib.LibraryID,
                                      scheme.schemeID,
                                    );
                                  }
                                }}
                                onChange={(e) =>
                                  patchScheme(
                                    lib.LibraryID,
                                    scheme.schemeID,
                                    { shelfID: e.target.value },
                                  )
                                }
                              >
                                <option value="">
                                  {messages.bookShelfNone}
                                </option>
                                {scheme.shelves.length === 0 ? (
                                  <option value="__loading" disabled>
                                    {scheme.loadingShelves
                                      ? "…"
                                      : messages.bookSchemeEmpty}
                                  </option>
                                ) : (
                                  scheme.shelves.map((shelf, index) => (
                                    <option
                                      key={shelf.ShelfID}
                                      value={shelf.ShelfID}
                                    >
                                      {shelf.Name}
                                      {index === 0
                                        ? ` (${messages.defaultBadge})`
                                        : ""}
                                    </option>
                                  ))
                                )}
                              </select>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>

              <div className="add-book__queues">
                <label className="add-book__check">
                  <input
                    type="checkbox"
                    checked={form.addToQueue}
                    onChange={(e) => patch({ addToQueue: e.target.checked })}
                  />
                  {messages.bookAddToQueue}
                </label>
                <label className="add-book__check">
                  <input
                    type="checkbox"
                    checked={form.addToPurchaseQueue}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      patch({ addToPurchaseQueue: checked });
                      if (checked) {
                        // Buy-queue books may stay unshelved until purchased.
                        setPlacements((prev) => {
                          const next: typeof prev = {};
                          for (const [libID, row] of Object.entries(prev)) {
                            next[libID] = {
                              ...row,
                              schemes: row.schemes.map((s) => ({
                                ...s,
                                shelfID: "",
                              })),
                            };
                          }
                          return next;
                        });
                      }
                    }}
                  />
                  {messages.bookAddToPurchaseQueue}
                </label>
                {form.addToPurchaseQueue ? (
                  <p className="add-book__placement-hint">
                    {messages.bookQueueNoShelfHint}
                  </p>
                ) : null}
              </div>
            </CollapsibleSection>
            </fieldset>
          </section>
        </div>

        <aside className="add-book__preview surface-panel" aria-live="polite">
          <p className="type-meta add-book__assist-label">
            {messages.addBookPreviewLabel}
          </p>
          <div className="add-book__preview-stage">
            {coverPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className="add-book__preview-cover"
                src={coverPreview}
                alt=""
              />
            ) : (
              <div
                className={cn(
                  "add-book__preview-cover",
                  "is-empty",
                  coverPalette && "has-color",
                )}
                style={
                  coverPalette
                    ? {
                        background: coverPalette.hex,
                        color:
                          coverPalette.luminance >= 0.45 ? "#1a1510" : "#f7f2e8",
                      }
                    : undefined
                }
                aria-hidden
              >
                <span>{messages.addBookCoverPlaceholder}</span>
              </div>
            )}
            <div className="add-book__preview-meta">
              <p
                className={cn(
                  "add-book__preview-title type-book-title",
                  !form.title.trim() && "is-placeholder",
                )}
              >
                {previewTitle}
              </p>
              {form.titleOriginal.trim() ? (
                <p className="add-book__preview-original">
                  {form.titleOriginal}
                </p>
              ) : null}
              {form.author.trim() ? (
                <p className="add-book__preview-author">{form.author}</p>
              ) : null}
              <p className="add-book__preview-line">
                {[
                  form.publisher.trim() || null,
                  form.publishYear.trim() || null,
                  previewWorkKind,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>

          <div className="add-book__progress" aria-live="polite">
            <div className="add-book__progress-head">
              <p className="type-meta">تکمیل</p>
              <span className="type-tabular type-meta">{progressPct}٪</span>
            </div>
            <div
              className="add-book__progress-track"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span
                className="add-book__progress-fill"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="type-secondary add-book__progress-hint">
              {messages.addBookProgressHint}
            </p>
          </div>
        </aside>
      </div>

      <footer className="add-book__footer">
        {error ? (
          <p className="scheme-error add-book__footer-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="add-book__actions">
          <Button
            type="button"
            disabled={busy || blockedBySimilar}
            className={cn(blockedBySimilar && "is-blocked")}
            onClick={() => void save(false)}
          >
            {busy ? messages.bookSaving : messages.bookSave}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={busy || blockedBySimilar}
            onClick={() => void save(true)}
          >
            {messages.saveAndAdd}
          </Button>
        </div>
      </footer>
    </div>
  );
}
