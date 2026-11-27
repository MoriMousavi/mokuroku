"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BookLanguageFields } from "@/components/library/book-language-fields";
import { BookstoreSelect } from "@/components/library/bookstore-select";
import { CoverColorPicker } from "@/components/ui/cover-color-picker";
import { ImageSlot } from "@/components/ui/image-slot";
import { CollapsibleSection } from "@/components/ui/collapsible-section";
import { JalaliDatePicker } from "@/components/ui/jalali-date-picker";
import { MultiChipSelect } from "@/components/ui/multi-chip-select";
import { TagInput } from "@/components/ui/tag-input";
import {
  BINDING_TYPES,
  BOOK_FORMATS,
  BOOK_TYPES,
  GENRES,
  PHYSICAL_CONDITIONS,
  PRIMARY_CATEGORIES,
  READING_STATUSES,
  TRIM_SIZES,
} from "@/lib/catalogs/book-catalogs";
import { compareIsoDates } from "@/lib/dates/jalali";
import type { Messages } from "@/lib/i18n";
import { DEFAULT_LANGUAGE_CODE } from "@/lib/languages";
import {
  formatMoneyAmount,
  formatRialTomanHint,
  parseMoneyAmount,
} from "@/lib/money";
import { normalizeRating } from "@/lib/rating";
import { workKindLabel } from "@/lib/work-kind-labels";
import { cn } from "@/lib/utils";
import { BookRating } from "@/components/ui/book-rating";
type LibraryOption = {
  LibraryID: string;
  Name: string;
  IsDefault: boolean;
};

type SchemeOption = {
  ShelfSchemeID: string;
  Name: string;
  IsDefault: boolean;
};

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
  workKind: string;
  primaryCategory: string;
  genres: string[];
  topics: string[];
  keywords: string[];
  printRun: string;
  editionNumber: string;
  volumeNumber: string;
  totalVolumes: string;
  coverPriceText: string;
  purchasePriceText: string;
  bookFormat: string;
  bindingType: string;
  trimSize: string;
  pageCount: string;
  acquiredDate: string;
  isGift: boolean;
  giftFrom: string;
  bookstore: string;
  storageLocation: string;
  physicalCondition: string;
  personalNote: string;
  plotSummary: string;
  readerTakeaways: string;
  readingStatus: ReadingStatusValue;
  readingStartedAt: string;
  readingFinishedAt: string;
  readingProgressPercent: number;
  readingNotes: string;
  quotes: string;
  userRating: number | null;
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
  language: boolean;
  category: boolean;
  publish: boolean;
  physical: boolean;
  acquisition: boolean;
  reading: boolean;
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
  const [keywordSuggestions, setKeywordSuggestions] = useState<string[]>([]);
  useEffect(() => {
    void fetch("/api/keywords")
      .then((r) => r.json())
      .then((d: { keywords?: Array<{ Keyword: string }> }) =>
        setKeywordSuggestions((d.keywords ?? []).map((k) => k.Keyword)),
      )
      .catch(() => {});
  }, []);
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
  const [form, setForm] = useState<FormState>({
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
    editionNote: "",
    description: "",
    workKind: "general",
    primaryCategory: "",
    genres: [],
    topics: [],
    keywords: [],
    printRun: "",
    editionNumber: "",
    volumeNumber: "",
    totalVolumes: "",
    coverPriceText: "",
    purchasePriceText: "",
    bookFormat: "print",
    bindingType: "paperback",
    trimSize: "",
    pageCount: "",
    acquiredDate: "",
    isGift: false,
    giftFrom: "",
    bookstore: "",
    storageLocation: "",
    physicalCondition: "",
    personalNote: "",
    plotSummary: "",
    readerTakeaways: "",
    readingStatus: "unread",
    readingStartedAt: "",
    readingFinishedAt: "",
    readingProgressPercent: 0,
    readingNotes: "",
    quotes: "",
    userRating: null,
    addToQueue: false,
    addToPurchaseQueue: false,
    coverPath: "",
    coverColor: "",
    enrichmentSource: "",
  });
  const [open, setOpen] = useState<OpenSections>({
    language: false,
    category: false,
    publish: false,
    physical: false,
    acquisition: false,
    reading: false,
  });
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [similar, setSimilar] = useState<SimilarItem[]>([]);
  const [ackSimilar, setAckSimilar] = useState(false);
  const [busy, setBusy] = useState(false);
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
      const list = res.ok ? (data.schemes ?? []) : [];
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

  const showStartDate =
    form.readingStatus === "reading" ||
    form.readingStatus === "read" ||
    form.readingStatus === "abandoned";
  const showEndDate =
    form.readingStatus === "read" || form.readingStatus === "abandoned";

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

  async function save() {
    setError(null);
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
          workKind: form.workKind,
          primaryCategory: form.primaryCategory,
          genres: form.genres,
          topics: form.topics,
          keywords: form.keywords,
          printRun: form.printRun,
          editionNumber: form.editionNumber,
          volumeNumber: form.volumeNumber,
          totalVolumes: form.totalVolumes,
          coverPriceAmount: parseMoneyAmount(form.coverPriceText),
          purchasePriceAmount: form.isGift
            ? null
            : parseMoneyAmount(form.purchasePriceText),
          bookFormat: form.bookFormat,
          bindingType: form.bindingType,
          trimSize: form.trimSize,
          pageCount: parseMoneyAmount(form.pageCount),
          acquiredDate: form.acquiredDate,
          bookstore: form.isGift ? "" : form.bookstore,
          isGift: form.isGift,
          giftFrom: form.isGift ? form.giftFrom : "",
          storageLocation: form.storageLocation,
          physicalCondition: form.physicalCondition,
          personalNote: form.personalNote,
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
          coverPath: form.coverPath || null,
          coverColor: form.coverColor,
          enrichmentSource: form.enrichmentSource,
          shelfID: (() => {
            const home = placements[libraryID];
            const picked = home?.schemes.find(
              (s) => s.enabled && (s.shelfID || s.shelves[0]?.ShelfID),
            );
            return picked?.shelfID || picked?.shelves[0]?.ShelfID || null;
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
                ? [
                    {
                      libraryID: lib.LibraryID,
                      shelfID: null,
                      schemeID: null,
                    },
                  ]
                : enabled.map((s) => ({
                    libraryID: lib.LibraryID,
                    shelfID: s.shelfID || s.shelves[0]?.ShelfID || null,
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
      router.push(returnHref);
      router.refresh();
    } catch {
      setError(messages.bookSaveError);
    } finally {
      setBusy(false);
    }
  }

  const essentialsDone =
    (form.title.trim() ? 1 : 0) + (form.author.trim() ? 1 : 0);
  const enrichDone =
    (form.description.trim() ? 1 : 0) +
    (form.coverPath ? 1 : 0) +
    (form.publisher.trim() || form.isbn.trim() ? 1 : 0);
  const progressPct = Math.round(((essentialsDone + enrichDone) / 5) * 100);

  const sectionComplete = {
    language:
      form.isTranslation ||
      form.originalLanguage !== DEFAULT_LANGUAGE_CODE ||
      Boolean(form.sourceLanguage.trim()),
    category:
      Boolean(form.primaryCategory) ||
      form.genres.length > 0 ||
      form.topics.length > 0 ||
      form.keywords.length > 0,
    publish: Boolean(
      form.publisher.trim() ||
        form.publishYear.trim() ||
        form.isbn.trim() ||
        form.translator.trim() ||
        form.printRun.trim() ||
        form.editionNumber.trim() ||
        form.editionNote.trim() ||
        form.volumeNumber.trim() ||
        form.totalVolumes.trim(),
    ),
    physical: Boolean(
      form.pageCount.trim() ||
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
        form.storageLocation.trim() ||
        form.physicalCondition ||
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

  const workKinds = BOOK_TYPES.filter(
    (o) => !["poetry", "play", "screenplay", "essay"].includes(o.value),
  );

  const navItems = [
    { id: "main", label: messages.sectionMain },
    { id: "language", label: messages.sectionLanguage },
    { id: "category", label: messages.sectionCategory },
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
      id === "language" ||
      id === "category" ||
      id === "publish" ||
      id === "physical" ||
      id === "acquisition" ||
      id === "reading"
    ) {
      setOpen((prev) => ({ ...prev, [id]: true }));
    }
  }

  const previewTitle = form.title.trim() || messages.addBookPreviewEmpty;
  const previewWorkKind = workKindLabel(form.workKind, messages);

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

            <div id="sec-main" className="add-book__block">
              <div className="add-book__block-head">
                <h2 className="add-book__section-title type-section">
                  {messages.sectionMain}
                </h2>
              </div>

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

                <div className="add-book__cover-slot">
                  <Label>{messages.bookCoverUpload}</Label>
                  <ImageSlot
                    className="add-book__cover-drop"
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
                  <Input
                    id="book-author"
                    value={form.author}
                    maxLength={300}
                    onChange={(e) => patch({ author: e.target.value })}
                  />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-work-kind">{messages.bookWorkKind}</Label>
                  <select
                    id="book-work-kind"
                    className="scheme-select"
                    value={form.workKind}
                    onChange={(e) => patch({ workKind: e.target.value })}
                  >
                    {workKinds.map((kind) => (
                      <option key={kind.value} value={kind.value}>
                        {workKindLabel(kind.value, messages)}
                      </option>
                    ))}
                  </select>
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
            </div>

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
              <div className="add-book__grid">
                <div className="add-book__field">
                  <Label htmlFor="book-primary-cat">
                    {messages.bookPrimaryCategory}
                  </Label>
                  <select
                    id="book-primary-cat"
                    className="scheme-select"
                    value={form.primaryCategory}
                    onChange={(e) =>
                      patch({ primaryCategory: e.target.value })
                    }
                  >
                    <option value="">—</option>
                    {PRIMARY_CATEGORIES.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.labelFa}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="add-book__field add-book__field--wide">
                  <Label>{messages.bookGenres}</Label>
                  <MultiChipSelect
                    options={GENRES}
                    values={form.genres}
                    onChange={(genres) => patch({ genres })}
                    disabled={busy}
                  />
                </div>
                <div className="add-book__field add-book__field--wide">
                  <Label>{messages.bookTopics}</Label>
                  <TagInput
                    values={form.topics}
                    onChange={(topics) => patch({ topics })}
                    placeholder={messages.bookTopicsHint}
                    disabled={busy}
                  />
                </div>
                <div className="add-book__field add-book__field--wide">
                  <Label>{messages.bookKeywords}</Label>
                  <TagInput
                    values={form.keywords}
                    suggestions={keywordSuggestions}
                    onChange={(keywords) => patch({ keywords })}
                    placeholder={messages.bookKeywordsHint}
                    disabled={busy}
                  />
                </div>
              </div>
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
                  <Input
                    id="book-publisher"
                    value={form.publisher}
                    maxLength={300}
                    onChange={(e) => patch({ publisher: e.target.value })}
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
                  <Label htmlFor="book-print-run">
                    {messages.bookPrintRun}
                  </Label>
                  <Input
                    id="book-print-run"
                    value={form.printRun}
                    maxLength={40}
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
                    onChange={(e) =>
                      patch({ editionNumber: e.target.value })
                    }
                  />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-isbn">{messages.bookIsbn}</Label>
                  <Input
                    id="book-isbn"
                    value={form.isbn}
                    maxLength={32}
                    onChange={(e) => patch({ isbn: e.target.value })}
                  />
                </div>
                {form.isTranslation ? (
                  <div className="add-book__field">
                    <Label htmlFor="book-translator">
                      {messages.bookTranslator}
                    </Label>
                    <Input
                      id="book-translator"
                      value={form.translator}
                      maxLength={300}
                      onChange={(e) =>
                        patch({ translator: e.target.value })
                      }
                    />
                  </div>
                ) : null}
                <div className="add-book__field">
                  <Label htmlFor="book-vol">
                    {messages.bookVolumeNumber}
                  </Label>
                  <Input
                    id="book-vol"
                    value={form.volumeNumber}
                    maxLength={40}
                    onChange={(e) => patch({ volumeNumber: e.target.value })}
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
                    onChange={(e) => patch({ totalVolumes: e.target.value })}
                  />
                </div>
                <div className="add-book__field add-book__field--wide">
                  <Label htmlFor="book-edition">{messages.bookEdition}</Label>
                  <Input
                    id="book-edition"
                    value={form.editionNote}
                    maxLength={300}
                    onChange={(e) => patch({ editionNote: e.target.value })}
                  />
                </div>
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
                  <Label htmlFor="book-format">{messages.bookFormat}</Label>
                  <select
                    id="book-format"
                    className="scheme-select"
                    value={form.bookFormat}
                    onChange={(e) => patch({ bookFormat: e.target.value })}
                  >
                    {BOOK_FORMATS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.labelFa}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-binding">{messages.bookBinding}</Label>
                  <select
                    id="book-binding"
                    className="scheme-select"
                    value={form.bindingType}
                    onChange={(e) => patch({ bindingType: e.target.value })}
                  >
                    {BINDING_TYPES.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.labelFa}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-trim">{messages.bookTrimSize}</Label>
                  <select
                    id="book-trim"
                    className="scheme-select"
                    value={form.trimSize}
                    onChange={(e) => patch({ trimSize: e.target.value })}
                  >
                    <option value="">—</option>
                    {TRIM_SIZES.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.labelFa}
                      </option>
                    ))}
                  </select>
                </div>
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
                      {messages.bookCurrencyRial}
                    </span>
                  </div>
                  {(() => {
                    const hint = formatRialTomanHint(
                      parseMoneyAmount(form.coverPriceText),
                    );
                    return hint ? (
                      <p className="add-book__money-hint" dir="rtl">
                        {hint}
                      </p>
                    ) : null;
                  })()}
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
                      {messages.bookCurrencyRial}
                    </span>
                  </div>
                  {!form.isGift
                    ? (() => {
                        const hint = formatRialTomanHint(
                          parseMoneyAmount(form.purchasePriceText),
                        );
                        return hint ? (
                          <p className="add-book__money-hint" dir="rtl">
                            {hint}
                          </p>
                        ) : null;
                      })()
                    : null}
                </div>
                <div className="add-book__field">
                  <Label>{messages.bookAcquiredDate}</Label>
                  <JalaliDatePicker
                    value={form.acquiredDate}
                    onChange={(acquiredDate) => patch({ acquiredDate })}
                    disabled={busy}
                    placeholder={messages.bookDatePlaceholder}
                    clearLabel={messages.bookDateClear}
                  />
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
                  <div className="add-book__field">
                    <Label htmlFor="book-gift-from">
                      {messages.bookGiftFrom}
                    </Label>
                    <Input
                      id="book-gift-from"
                      value={form.giftFrom}
                      maxLength={300}
                      disabled={busy}
                      placeholder={messages.bookGiftFromPlaceholder}
                      onChange={(e) => patch({ giftFrom: e.target.value })}
                    />
                  </div>
                ) : null}
                <div className="add-book__field">
                  <Label htmlFor="book-storage">
                    {messages.bookStorageLocation}
                  </Label>
                  <Input
                    id="book-storage"
                    value={form.storageLocation}
                    maxLength={300}
                    onChange={(e) =>
                      patch({ storageLocation: e.target.value })
                    }
                  />
                </div>
                <div className="add-book__field">
                  <Label htmlFor="book-condition">
                    {messages.bookPhysicalCondition}
                  </Label>
                  <select
                    id="book-condition"
                    className="scheme-select"
                    value={form.physicalCondition}
                    onChange={(e) =>
                      patch({ physicalCondition: e.target.value })
                    }
                  >
                    <option value="">—</option>
                    {PHYSICAL_CONDITIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.labelFa}
                      </option>
                    ))}
                  </select>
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
                <div className="add-book__field">
                  <Label htmlFor="book-status">
                    {messages.bookReadingStatus}
                  </Label>
                  <select
                    id="book-status"
                    className="scheme-select"
                    value={form.readingStatus}
                    onChange={(e) =>
                      setReadingStatus(e.target.value as ReadingStatusValue)
                    }
                  >
                    {READING_STATUSES.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.labelFa}
                      </option>
                    ))}
                  </select>
                </div>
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
                    disabled={form.readingStatus === "unread"}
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
                {showStartDate ? (
                  <div className="add-book__field">
                    <Label>{messages.bookReadingStartedAt}</Label>
                    <JalaliDatePicker
                      value={form.readingStartedAt}
                      onChange={(readingStartedAt) =>
                        patch({ readingStartedAt })
                      }
                      disabled={busy}
                      placeholder={messages.bookDatePlaceholder}
                      clearLabel={messages.bookDateClear}
                    />
                  </div>
                ) : null}
                {showEndDate || form.readingStatus === "reading" ? (
                  <div className="add-book__field">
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
                  <Label>{messages.bookUserRating}</Label>
                  <BookRating
                    value={form.userRating}
                    disabled={busy}
                    clearLabel={messages.bookUserRatingClear}
                    onChange={(userRating) => patch({ userRating })}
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

            <div id="sec-placement" className="add-book__placement">
              <p className="add-book__placement-title">
                {messages.bookPlacementTitle}
              </p>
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
                                value={
                                  scheme.shelfID ||
                                  scheme.shelves[0]?.ShelfID ||
                                  ""
                                }
                                disabled={
                                  busy ||
                                  !scheme.enabled ||
                                  scheme.loadingShelves ||
                                  scheme.shelves.length === 0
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
                                {scheme.shelves.length === 0 ? (
                                  <option value="">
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
            </div>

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
                  onChange={(e) =>
                    patch({ addToPurchaseQueue: e.target.checked })
                  }
                />
                {messages.bookAddToPurchaseQueue}
              </label>
            </div>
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
              <div className="add-book__preview-cover is-empty" aria-hidden>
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
            onClick={() => void save()}
          >
            {busy ? messages.bookSaving : messages.bookSave}
          </Button>
        </div>
      </footer>
    </div>
  );
}
