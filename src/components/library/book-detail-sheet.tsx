"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronUp, Pencil, Save, Trash2, X } from "lucide-react";
import { BookRating } from "@/components/ui/book-rating";
import {
  HonorMark,
  honorMarkLabel,
} from "@/components/marks/prize-marks";
import { HonorPicker, RatingWithHonor } from "@/components/ui/honor-picker";
import { RatingBadge } from "@/components/ui/rating-badge";
import { Button } from "@/components/ui/button";
import { CollapsibleSection } from "@/components/ui/collapsible-section";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BookCharactersEditor } from "@/components/library/book-characters-editor";
import { BookStudyPanel } from "@/components/library/book-study-panel";
import {
  parseBookCharacters,
  serializeBookCharacters,
  type BookCharacter,
} from "@/lib/catalogs/book-characters";
import { CoverColorPicker } from "@/components/ui/cover-color-picker";
import { BookLanguageFields } from "@/components/library/book-language-fields";
import { JalaliDatePicker } from "@/components/ui/jalali-date-picker";
import {
  BINDING_TYPES,
  BOOK_FORMATS,
  LEGACY_PHYSICAL_CONDITIONS,
  PHYSICAL_CONDITIONS,
  READING_STATUSES,
  TRIM_SIZES,
  DEFAULT_PHYSICAL_CONDITION,
  catalogLabel,
  isDigitalFormat,
} from "@/lib/catalogs/book-catalogs";
import {
  AuthorLinks,
  PublisherLinks,
  openPerson,
  openPublisher,
} from "@/components/library/book-links";
import { useSheetZIndex } from "@/lib/use-sheet-z-index";
import { ChoiceSegment } from "@/components/ui/choice-segment";
import { GiftFromField } from "@/components/library/gift-from-field";
import { WorkVolumesPanel } from "@/components/library/work-volumes-panel";
import {
  type RelatedLink,
  parseRelatedLinks,
  serializeRelatedLinks,
} from "@/lib/catalogs/related-links";
import { NamePicker } from "@/components/library/name-picker";
import { BookstoreSelect } from "@/components/library/bookstore-select";
import { KeywordPicker } from "@/components/library/keyword-picker";
import { BookTypeSelect } from "@/components/library/book-type-select";
import { CreatableSearchSelect } from "@/components/ui/creatable-search-select";
import {
  AcquiredDateField,
  ConditionField,
  DurationField,
  MultiVolumeFields,
  TomanField,
  TrimSizeField,
  acquiredModeOf,
  durationFromParts,
  durationParts,
  rialToTomanText,
  tomanToRial,
  useStorageOptions,
  GenreSelect,
  type AcquiredMode,
} from "@/components/library/book-form-fields";
import type { KeywordRef } from "@/lib/keywords";
import {
  SubjectCategoryFields,
  formatSubjectLabel,
} from "@/components/library/subject-category-fields";
import {
  formatMoneyAmount,
  formatTomanWords,
  parseMoneyAmount,
  rialsToToman,
} from "@/lib/money";
import {
  coverInkClass,
  getCoverColor,
  hashCoverTone,
  knownCoverColorId,
} from "@/lib/catalogs/cover-colors";
import { compareIsoDates, formatJalaliDisplay } from "@/lib/dates/jalali";
import type { Messages } from "@/lib/i18n";
import { DEFAULT_LANGUAGE_CODE } from "@/lib/languages";
import {
  pickPlacementForLibrary,
  type BookPlacementView,
} from "@/lib/placement-pick";
import { normalizeRating } from "@/lib/rating";
import { cn } from "@/lib/utils";

export type BookPersonChip = {
  UserRating?: number | null;
  PersonID: string;
  Name: string;
  Role: string;
  PhotoPath: string | null;
  MythicTier?: string;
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
  BookTypeID?: string;
  WorkKind: string;
  MainCategoryID?: string | null;
  SubCategoryID?: string | null;
  MainCategoryTitle?: string;
  SubCategoryTitle?: string;
  PrimaryCategory?: string;
  Genres?: string[];
  GenreIDs?: string[];
  GenreDetails?: Array<{
    GenreID: string;
    Title: string;
    GenreGroupID: string;
    GroupTitle: string;
    IsActive: boolean;
  }>;
  Topics?: string[];
  Keywords?: string[];
  KeywordEntries?: KeywordRef[];
  PrintRun?: string;
  EditionNumber?: string;
  VolumeNumber?: string;
  TotalVolumes?: string;
  IsSetPrice?: boolean;
  SetPriceLocked?: boolean;
  CoverPriceAmount?: number | null;
  CoverPriceCurrency?: string;
  BookFormat?: string;
  BindingType?: string;
  IsSlipcase?: boolean;
  TrimSize?: string;
  PageCount?: number | null;
  ChapterCount?: number | null;
  StudyIntro?: string;
  CoreIdea?: string;
  StudyCritique?: string;
  StudyConclusion?: string;
  DurationMinutes?: number | null;
  AcquiredDate?: string;
  PurchasePriceAmount?: number | null;
  PurchasePriceCurrency?: string;
  Bookstore?: string;
  IsGift?: boolean;
  GiftFrom?: string;
  StorageLocation?: string;
  PhysicalCondition?: string;
  PersonalNote?: string;
  RelatedLinks?: string;
  ReadingStartedAt?: string;
  ReadingFinishedAt?: string;
  ReadingProgressPercent?: number;
  ReadingNotes?: string;
  Quotes?: string;
  Characters: string;
  PlotSummary: string;
  ReaderTakeaways: string;
  LastingImpression?: string;
  PersonalEvaluation?: string;
  CoverPath: string | null;
  CoverColor?: string;
  EnrichmentSource: string;
  ShelfID: string | null;
  ShelfName: string | null;
  ShelfSchemeID: string | null;
  ReadingStatus: string;
  UserRating: number | null;
  MasterpieceTier?: string;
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
  SchemeKind?: string;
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
  bookTypeID: string;
  workKind: string;
  enrichmentSource: string;
  coverColor: string;
  mainCategoryID: string;
  subCategoryID: string;
  keywords: KeywordRef[];
  genreIDs: string[];
  printRun: string;
  editionNumber: string;
  isMultiVolume: boolean;
  volumeNumber: string;
  totalVolumes: string;
  isSetPrice: boolean;
  bookFormat: string;
  bindingType: string;
  isSlipcase: boolean;
  trimSize: string;
  pageCount: string;
  chapterCount: string;
  durationHours: string;
  durationMins: string;
  coverPriceText: string;
  purchasePriceText: string;
  isGift: boolean;
  giftFrom: string;
  bookstore: string;
  acquiredDate: string;
  acquiredMode: AcquiredMode;
  storageLocation: string;
  physicalCondition: string;
  personalNote: string;
  relatedLinks: RelatedLink[];
  userRating: number | null;
  masterpieceTier: string;
};

type ReadingForm = {
  charactersEnabled: boolean;
  charactersList: BookCharacter[];
};

function faDate(iso: string | null | undefined): string {
  return formatJalaliDisplay(iso).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]!);
}

function formatDuration(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [
    h ? `${h.toLocaleString("fa-IR")} ساعت` : "",
    m ? `${m.toLocaleString("fa-IR")} دقیقه` : "",
  ]
    .filter(Boolean)
    .join(" و ");
}

function priceText(rials: number | null | undefined): string {
  if (rials === null || rials === undefined || rials <= 0) return "";
  const toman = rialsToToman(rials);
  return `${formatMoneyAmount(toman, "fa")} تومان (${formatTomanWords(toman)})`;
}

/** What the reader is actually doing with the book, for the compact header pill. */
function realStatus(
  book: BookDetailView,
  messages: Messages,
): { text: string; tone: string } {
  const s = book.ReadingStatus;
  if (s === "read") {
    const d = faDate(book.ReadingFinishedAt);
    return { text: d ? `${messages.readingStatusRead} · ${d}` : messages.readingStatusRead, tone: "read" };
  }
  if (s === "reading") {
    const p = book.ReadingProgressPercent ?? 0;
    return {
      text: p > 0 ? `${messages.readingStatusReading} · ${p.toLocaleString("fa-IR")}٪` : messages.readingStatusReading,
      tone: "reading",
    };
  }
  if (s === "abandoned") return { text: messages.readingStatusAbandoned, tone: "abandoned" };
  if (s === "paused") return { text: messages.readingStatusPaused, tone: "paused" };
  if (book.QueuePriority !== null) return { text: messages.studyStatusQueued, tone: "queued" };
  if (book.PurchaseQueuePriority !== null) return { text: "در صف خرید", tone: "queued" };
  return { text: messages.readingStatusUnread, tone: "unread" };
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
    bookTypeID: book.BookTypeID || "",
    workKind: book.WorkKind || "other",
    enrichmentSource: book.EnrichmentSource,
    coverColor: knownCoverColorId(book.CoverColor),
    mainCategoryID: book.MainCategoryID || "",
    subCategoryID: book.SubCategoryID || "",
    keywords: book.KeywordEntries ?? [],
    genreIDs: book.GenreIDs ?? [],
    printRun: book.PrintRun || "",
    editionNumber: book.EditionNumber || "",
    isMultiVolume: Boolean(book.VolumeNumber || book.TotalVolumes),
    volumeNumber: book.VolumeNumber || "",
    totalVolumes: book.TotalVolumes || "",
    isSetPrice: !!book.IsSetPrice,
    bookFormat: book.BookFormat || "print",
    bindingType: book.BindingType || "paperback",
    isSlipcase: !!book.IsSlipcase,
    trimSize: book.TrimSize || "",
    pageCount: book.PageCount ? String(book.PageCount) : "",
    chapterCount: book.ChapterCount ? String(book.ChapterCount) : "",
    durationHours: durationParts(book.DurationMinutes).hours,
    durationMins: durationParts(book.DurationMinutes).mins,
    coverPriceText: rialToTomanText(book.CoverPriceAmount),
    purchasePriceText: rialToTomanText(book.PurchasePriceAmount),
    isGift: !!book.IsGift,
    giftFrom: book.GiftFrom || "",
    bookstore: book.Bookstore || "",
    acquiredDate: book.AcquiredDate || "",
    acquiredMode: acquiredModeOf(book.AcquiredDate || ""),
    storageLocation: book.StorageLocation || "",
    physicalCondition: book.PhysicalCondition || DEFAULT_PHYSICAL_CONDITION,
    personalNote: book.PersonalNote || "",
    relatedLinks: parseRelatedLinks(book.RelatedLinks),
    userRating: normalizeRating(book.UserRating),
    masterpieceTier: book.MasterpieceTier || "",
  };
}

function toReadingForm(book: BookDetailView): ReadingForm {
  const charactersList = parseBookCharacters(book.Characters);
  return {
    charactersEnabled: charactersList.length > 0,
    charactersList,
  };
}

function BookViewSummary({
  book,
  messages,
  expanded = false,
}: {
  book: BookDetailView;
  messages: Messages;
  expanded?: boolean;
}) {
  const [showAll, setShowAll] = useState(expanded);
  useEffect(() => {
    setShowAll(expanded);
  }, [expanded]);
  type Row = { label: string; value: React.ReactNode; key: string };
  const make = () => {
    const list: Row[] = [];
    const push = (
      label: string,
      value: string | number | null | undefined,
      node?: React.ReactNode,
    ) => {
      const text =
        value === null || value === undefined ? "" : String(value).trim();
      if (text) list.push({ label, value: node ?? text, key: label });
    };
    return { list, push };
  };

  const main = make();
  main.push(
    messages.bookPublisher,
    book.Publisher,
    book.Publisher ? <PublisherLinks names={book.Publisher} /> : "",
  );
  main.push(
    messages.bookTranslator,
    book.Translator,
    <AuthorLinks names={book.Translator} />,
  );
  main.push(messages.bookYear, book.PublishYear);
  if (book.BookFormat === "audiobook") {
    main.push("مدت زمان اثر", formatDuration(book.DurationMinutes));
  } else {
    main.push(
      messages.bookPageCount,
      book.PageCount ? book.PageCount.toLocaleString("fa-IR") : "",
    );
  }
  main.push(
    messages.bookChapterCount,
    book.ChapterCount ? book.ChapterCount.toLocaleString("fa-IR") : "",
  );
  main.push(
    messages.sectionCategory,
    formatSubjectLabel(
      book.MainCategoryTitle || book.PrimaryCategory || "",
      book.SubCategoryTitle || (book.Topics ?? [])[0] || "",
    ),
  );

  const extra = make();
  extra.push(messages.bookTitleEn, book.TitleEn);
  extra.push(messages.bookTitleOriginal, book.TitleOriginal);
  extra.push(messages.bookIsbn, book.ISBN);
  extra.push(
    messages.bookKeywords,
    (book.KeywordEntries ?? [])
      .map((k) =>
        k.Meaning.trim() ? `${k.Term} — ${k.Meaning.trim()}` : k.Term,
      )
      .join("؛ ") || (book.Keywords ?? []).join("، "),
  );
  extra.push(
    messages.bookGenres,
    (book.GenreDetails?.length
      ? book.GenreDetails.map((g) => g.Title)
      : book.Genres ?? []
    ).join("، "),
  );
  extra.push(messages.bookPrintRun, book.PrintRun);
  extra.push(messages.bookEditionNumber, book.EditionNumber);
  extra.push(messages.bookEdition, book.EditionNote);
  if (book.VolumeNumber || book.TotalVolumes) {
    extra.push(
      "جلد",
      [book.VolumeNumber, book.TotalVolumes].filter(Boolean).join(" از "),
    );
  }
  extra.push(
    messages.bookFormat,
    book.BookFormat ? catalogLabel(BOOK_FORMATS, book.BookFormat) : "",
  );
  if (book.BookFormat !== "ebook" && book.BookFormat !== "audiobook") {
    extra.push(
      messages.bookBinding,
      book.BindingType ? catalogLabel(BINDING_TYPES, book.BindingType) : "",
    );
    extra.push(messages.bookSlipcase, book.IsSlipcase ? "✓" : "");
    extra.push(
      messages.bookTrimSize,
      book.TrimSize ? catalogLabel(TRIM_SIZES, book.TrimSize) : "",
    );
  }
  extra.push(messages.bookCoverPrice, priceText(book.CoverPriceAmount));
  extra.push(
    book.IsGift ? messages.bookAcquisitionGift : messages.bookPurchasePrice,
    book.IsGift ? book.GiftFrom || "✓" : priceText(book.PurchasePriceAmount),
  );
  extra.push(messages.bookAcquiredDate, faDate(book.AcquiredDate));
  extra.push(messages.bookBookstore, book.Bookstore);
  extra.push(messages.bookStorageLocation, book.StorageLocation);
  extra.push(
    messages.bookPhysicalCondition,
    book.PhysicalCondition
      ? catalogLabel(
          [...PHYSICAL_CONDITIONS, ...LEGACY_PHYSICAL_CONDITIONS],
          book.PhysicalCondition,
        )
      : "",
  );
  extra.push(messages.bookReadingStartedAt, faDate(book.ReadingStartedAt));
  extra.push(messages.bookReadingFinishedAt, faDate(book.ReadingFinishedAt));
  extra.push(messages.bookLookupSource, book.EnrichmentSource);

  const notes: Array<{ label: string; value: string }> = [];
  if (book.Description?.trim()) {
    notes.push({ label: messages.bookDescription, value: book.Description });
  }
  if (book.PersonalNote?.trim()) {
    notes.push({ label: messages.bookPersonalNote, value: book.PersonalNote });
  }
  const relatedLinks = parseRelatedLinks(book.RelatedLinks);

  const renderFacts = (rows: Row[]) => (
    <dl className="book-sheet__view-facts">
      {rows.map((row) => (
        <div key={row.key} className="book-sheet__view-fact">
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );

  return (
    <div className="book-sheet__view">
      {main.list.length > 0 ? renderFacts(main.list) : null}
      {notes.slice(0, showAll ? notes.length : 1).map((note) => (
        <section key={note.label} className="book-sheet__view-note">
          <h3>{note.label}</h3>
          <p>{note.value}</p>
        </section>
      ))}
      {relatedLinks.length > 0 ? (
        <section className="book-sheet__view-note">
          <h3>{messages.personRelatedLinks}</h3>
          <ul className="person-links">
            {relatedLinks.map((link, i) => (
              <li key={`${link.Url}-${i}`}>
                {link.Url ? (
                  <a href={link.Url} target="_blank" rel="noreferrer">
                    {link.Label || link.Url}
                  </a>
                ) : (
                  link.Label
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {showAll && extra.list.length > 0 ? renderFacts(extra.list) : null}
      {extra.list.length > 0 || notes.length > 1 ? (
        <button
          type="button"
          className="book-sheet__more"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? "بستن جزئیات" : "جزئیات"}
          {showAll ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      ) : null}
    </div>
  );
}

type ExtraSection =
  | "category"
  | "keywords"
  | "publish"
  | "physical"
  | "acquisition";

/** Edit-mode fields shared in shape with the add-book form, one section at a time. */
function BookExtraEditFields({
  form,
  disabled,
  messages,
  onChange,
  section,
  setPriceLocked = false,
  isSetPrice = false,
  bookID,
  libraryID,
  onVolumesCompleted,
}: {
  form: BibForm;
  disabled: boolean;
  messages: Messages;
  onChange: (next: Partial<BibForm>) => void;
  section: ExtraSection;
  setPriceLocked?: boolean;
  isSetPrice?: boolean;
  bookID?: string;
  libraryID?: string;
  onVolumesCompleted?: () => void;
}) {
  const { storageOptions } = useStorageOptions();
  const digital = isDigitalFormat(form.bookFormat);

  if (section === "category") {
    return (
      <>
        <SubjectCategoryFields
          messages={messages}
          disabled={disabled}
          includeInactive
          mainCategoryID={form.mainCategoryID}
          subCategoryID={form.subCategoryID}
          onChange={(next) => onChange(next)}
        />
        <div className="add-book__grid" style={{ marginTop: "0.75rem" }}>
          <div className="add-book__field add-book__field--wide">
            <Label>{messages.bookGenres}</Label>
            <GenreSelect
              id="sheet-genres"
              values={form.genreIDs}
              keepGenreIDs={form.genreIDs}
              disabled={disabled}
              onChange={(genreIDs) => onChange({ genreIDs })}
            />
          </div>
        </div>
      </>
    );
  }

  if (section === "keywords") {
    return (
      <>
        <p className="add-book__section-hint">{messages.bookKeywordsHint}</p>
        <KeywordPicker
          id="sheet-keywords"
          values={form.keywords}
          disabled={disabled}
          onChange={(keywords) => onChange({ keywords })}
        />
      </>
    );
  }

  if (section === "publish") {
    return (
      <div className="add-book__grid add-book__grid--compact">
        <div className="add-book__field">
          <Label htmlFor="sheet-print-run">{messages.bookPrintRun}</Label>
          <Input
            id="sheet-print-run"
            value={form.printRun}
            maxLength={40}
            inputMode="numeric"
            disabled={disabled}
            onChange={(e) => onChange({ printRun: e.target.value })}
          />
        </div>
        <div className="add-book__field">
          <Label htmlFor="sheet-edition-num">{messages.bookEditionNumber}</Label>
          <Input
            id="sheet-edition-num"
            value={form.editionNumber}
            maxLength={40}
            inputMode="numeric"
            disabled={disabled}
            onChange={(e) => onChange({ editionNumber: e.target.value })}
          />
        </div>
        <div className="add-book__field">
          <Label>{messages.bookEdition}</Label>
          <Input
            value={form.editionNote}
            disabled={disabled}
            onChange={(e) => onChange({ editionNote: e.target.value })}
          />
        </div>
        <MultiVolumeFields
          idPrefix="sheet"
          enabled={form.isMultiVolume}
          volume={form.volumeNumber}
          total={form.totalVolumes}
          volumeLabel={messages.bookVolumeNumber}
          totalLabel={messages.bookTotalVolumes}
          disabled={disabled}
          onChange={({ enabled, volume, total }) =>
            onChange({
              isMultiVolume: enabled,
              volumeNumber: volume,
              totalVolumes: total,
              isSetPrice: enabled ? form.isSetPrice : false,
            })
          }
        />
        {form.isMultiVolume ? (
          <div className="add-book__field add-book__field--check">
            <label className="add-book__check">
              <input
                type="checkbox"
                checked={form.isSetPrice}
                disabled={disabled || setPriceLocked}
                onChange={(e) => onChange({ isSetPrice: e.target.checked })}
              />
              <span>{messages.bookSetPrice}</span>
            </label>
            <p className="book-lang__hint">{messages.bookSetPriceHint}</p>
          </div>
        ) : null}
        {form.isMultiVolume && bookID && libraryID ? (
          <WorkVolumesPanel
            bookID={bookID}
            libraryID={libraryID}
            volumeNumber={form.volumeNumber}
            totalVolumes={form.totalVolumes}
            disabled={disabled}
            messages={messages}
            onCompleted={onVolumesCompleted}
          />
        ) : null}
      </div>
    );
  }

  if (section === "physical") {
    return (
      <div className="add-book__grid">
        <div className="add-book__field">
          <Label id="sheet-format-label">{messages.bookFormat}</Label>
          <ChoiceSegment
            value={form.bookFormat}
            labelledBy="sheet-format-label"
            disabled={disabled}
            appearance="choices"
            options={BOOK_FORMATS.map((o) => ({
              value: o.value,
              label: o.labelFa,
            }))}
            onChange={(bookFormat) => onChange({ bookFormat })}
          />
        </div>
        {!digital ? (
          <>
            <div className="add-book__field">
              <Label id="sheet-binding-label">{messages.bookBinding}</Label>
              <ChoiceSegment
                value={form.bindingType}
                labelledBy="sheet-binding-label"
                disabled={disabled}
                appearance="choices"
                options={BINDING_TYPES.map((o) => ({
                  value: o.value,
                  label: o.labelFa,
                }))}
                onChange={(bindingType) => onChange({ bindingType })}
              />
            </div>
            <div className="add-book__field add-book__field--check">
              <label className="add-book__check">
                <input
                  type="checkbox"
                  checked={form.isSlipcase}
                  disabled={disabled}
                  onChange={(e) => onChange({ isSlipcase: e.target.checked })}
                />
                <span>{messages.bookSlipcase}</span>
              </label>
            </div>
            <TrimSizeField
              id="sheet-trim"
              label={messages.bookTrimSize}
              value={form.trimSize}
              disabled={disabled}
              onChange={(trimSize) => onChange({ trimSize })}
            />
          </>
        ) : null}
        {form.bookFormat === "audiobook" ? (
          <DurationField
            idPrefix="sheet-duration"
            hours={form.durationHours}
            mins={form.durationMins}
            disabled={disabled}
            onChange={({ hours, mins }) =>
              onChange({ durationHours: hours, durationMins: mins })
            }
          />
        ) : (
          <div className="add-book__field">
            <Label htmlFor="sheet-pages">{messages.bookPageCount}</Label>
            <Input
              id="sheet-pages"
              value={form.pageCount}
              inputMode="numeric"
              dir="ltr"
              disabled={disabled}
              onChange={(e) => onChange({ pageCount: e.target.value })}
            />
          </div>
        )}
        <div className="add-book__field">
          <Label htmlFor="sheet-chapters">{messages.bookChapterCount}</Label>
          <Input
            id="sheet-chapters"
            value={form.chapterCount}
            inputMode="numeric"
            disabled={disabled}
            dir="ltr"
            onChange={(e) => onChange({ chapterCount: e.target.value })}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="add-book__grid">
      <div className="add-book__field add-book__field--wide">
        <ChoiceSegment
          value={form.isGift ? "gift" : "purchase"}
          disabled={disabled}
          appearance="choices"
          options={[
            { value: "purchase", label: messages.bookAcquisitionPurchase },
            { value: "gift", label: messages.bookAcquisitionGift },
          ]}
          onChange={(next) =>
            onChange(
              next === "gift"
                ? { isGift: true, purchasePriceText: "", bookstore: "" }
                : { isGift: false, giftFrom: "" },
            )
          }
        />
      </div>
      {setPriceLocked ? (
        <div className="add-book__field">
          <Label>{messages.bookSetPriceReadonly}</Label>
          <Input
            value={form.coverPriceText}
            disabled
            readOnly
            aria-readonly="true"
          />
        </div>
      ) : (
        <TomanField
          id="sheet-cover-price"
          label={isSetPrice ? messages.bookSetPrice : messages.bookCoverPrice}
          value={form.coverPriceText}
          disabled={disabled}
          onChange={(coverPriceText) => onChange({ coverPriceText })}
        />
      )}
      {!form.isGift ? (
        <TomanField
          id="sheet-buy-price"
          label={messages.bookPurchasePrice}
          value={form.purchasePriceText}
          disabled={disabled}
          onChange={(purchasePriceText) => onChange({ purchasePriceText })}
        />
      ) : (
        <GiftFromField
          id="sheet-gift-from"
          value={form.giftFrom}
          disabled={disabled}
          messages={messages}
          onChange={(giftFrom) => onChange({ giftFrom })}
        />
      )}
      <AcquiredDateField
        label={messages.bookAcquiredDate}
        mode={form.acquiredMode}
        value={form.acquiredDate}
        isGift={form.isGift}
        disabled={disabled}
        placeholder={messages.bookDatePlaceholder}
        clearLabel={messages.bookDateClear}
        onChange={({ mode, date }) =>
          onChange({ acquiredMode: mode, acquiredDate: date })
        }
      />
      {!form.isGift ? (
        <div className="add-book__field">
          <Label htmlFor="sheet-bookstore">{messages.bookBookstore}</Label>
          <BookstoreSelect
            id="sheet-bookstore"
            value={form.bookstore}
            disabled={disabled}
            messages={messages}
            onChange={(bookstore) => onChange({ bookstore })}
          />
        </div>
      ) : null}
      <div className="add-book__field">
        <Label htmlFor="sheet-storage">{messages.bookStorageLocation}</Label>
        <CreatableSearchSelect
          id="sheet-storage"
          value={form.storageLocation}
          options={storageOptions}
          disabled={disabled}
          placeholder="انتخاب کتابخانه یا محل نگهداری…"
          searchPlaceholder="جستجو یا نوشتن محل تازه…"
          emptyLabel="موردی نیست؛ بنویسید تا اضافه شود."
          addLabel={(q) => `افزودن «${q}»`}
          onChange={(storageLocation) => onChange({ storageLocation })}
        />
      </div>
      <ConditionField
        id="sheet-condition"
        label={messages.bookPhysicalCondition}
        value={form.physicalCondition}
        disabled={disabled}
        onChange={(physicalCondition) => onChange({ physicalCondition })}
      />
      <div className="add-book__field add-book__field--wide">
        <Label htmlFor="sheet-personal-note">{messages.bookPersonalNote}</Label>
        <textarea
          id="sheet-personal-note"
          className="add-book__textarea"
          rows={3}
          value={form.personalNote}
          maxLength={8000}
          disabled={disabled}
          onChange={(e) => onChange({ personalNote: e.target.value })}
        />
      </div>
      <div className="add-book__field add-book__field--wide">
        <Label>{messages.personRelatedLinks}</Label>
        <div className="person-form__links">
          {form.relatedLinks.map((link, index) => (
            <div key={index} className="person-form__link-row">
              <Input
                value={link.Label}
                disabled={disabled}
                placeholder={messages.personLinkLabel}
                onChange={(e) =>
                  onChange({
                    relatedLinks: form.relatedLinks.map((l, i) =>
                      i === index ? { ...l, Label: e.target.value } : l,
                    ),
                  })
                }
              />
              <Input
                value={link.Url}
                disabled={disabled}
                dir="ltr"
                placeholder={messages.personLinkUrl}
                onChange={(e) =>
                  onChange({
                    relatedLinks: form.relatedLinks.map((l, i) =>
                      i === index ? { ...l, Url: e.target.value } : l,
                    ),
                  })
                }
              />
              <button
                type="button"
                className="directory-card__text-btn is-danger"
                disabled={disabled}
                onClick={() =>
                  onChange({
                    relatedLinks: form.relatedLinks.filter((_, i) => i !== index),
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
            disabled={disabled || form.relatedLinks.length >= 20}
            onClick={() =>
              onChange({
                relatedLinks: [...form.relatedLinks, { Label: "", Url: "" }],
              })
            }
          >
            {messages.personLinkAdd}
          </button>
        </div>
      </div>
    </div>
  );
}

function PlacementRow({
  library,
  placement,
  messages,
  bookID,
  onUpdated,
  preferredSchemeID,
  fallbackShelfID,
  initialShelves,
}: {
  library: OwnerLibrary;
  placement: BookPlacementView | undefined;
  messages: Messages;
  bookID: string;
  onUpdated: (book: BookDetailView) => void;
  /** Active library scheme — bind shelf from this layout when possible. */
  preferredSchemeID?: string;
  /** books.ShelfID fallback when Placements are missing/ambiguous. */
  fallbackShelfID?: string | null;
  initialShelves?: ShelfOption[];
}) {
  const initialShelf =
    placement?.ShelfID ||
    (fallbackShelfID && preferredSchemeID && placement?.ShelfSchemeID === preferredSchemeID
      ? fallbackShelfID
      : "") ||
    (fallbackShelfID && !placement?.ShelfID ? fallbackShelfID : "") ||
    "";
  const [schemeID, setSchemeID] = useState(
    placement?.ShelfSchemeID || preferredSchemeID || "",
  );
  const [shelfID, setShelfID] = useState(initialShelf);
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
        : preferredSchemeID &&
            schemeID === preferredSchemeID &&
            (initialShelves?.length ?? 0) > 0
          ? (initialShelves ?? [])
          : [];

  // Keep local select in sync when the parent re-picks placement after save/load.
  useEffect(() => {
    const nextShelf =
      placement?.ShelfID ||
      (fallbackShelfID && !placement?.ShelfID ? fallbackShelfID : "") ||
      "";
    setShelfID(nextShelf);
    if (placement?.ShelfSchemeID) {
      setSchemeID(placement.ShelfSchemeID);
    } else if (preferredSchemeID) {
      setSchemeID(preferredSchemeID);
    }
  }, [
    placement?.BookPlacementID,
    placement?.ShelfID,
    placement?.ShelfSchemeID,
    fallbackShelfID,
    preferredSchemeID,
  ]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetch(
        `/api/libraries/${encodeURIComponent(library.LibraryID)}/schemes`,
      );
      const data = (await res.json()) as { schemes?: SchemeOption[] };
      if (cancelled || !res.ok) return;
      const list = (data.schemes ?? []).filter(
        (s) => s.SchemeKind !== "author_auto" && s.SchemeKind !== "publisher_auto",
      );
      setSchemes(list);
      setSchemeID((current) => {
        if (current && list.some((s) => s.ShelfSchemeID === current)) return current;
        const preferred = (preferredSchemeID ?? "").trim();
        if (preferred && list.some((s) => s.ShelfSchemeID === preferred)) {
          return preferred;
        }
        const own = placement?.ShelfSchemeID;
        return (
          (own && list.some((s) => s.ShelfSchemeID === own) ? own : undefined) ??
          list.find((s) => s.IsDefault)?.ShelfSchemeID ??
          list[0]?.ShelfSchemeID ??
          ""
        );
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [library.LibraryID, placement?.ShelfSchemeID, preferredSchemeID]);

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

  // After shelves load, if select is empty but placement/fallback matches this
  // scheme, bind it so save-without-change cannot clear the shelf.
  useEffect(() => {
    if (!schemeID || shelves.length === 0) return;
    if (shelfID && shelves.some((s) => s.ShelfID === shelfID)) return;
    const candidates = [
      placement?.ShelfSchemeID === schemeID ? placement?.ShelfID : null,
      preferredSchemeID === schemeID ? fallbackShelfID : null,
      placement?.ShelfID,
      fallbackShelfID,
    ];
    for (const id of candidates) {
      const next = (id ?? "").trim();
      if (next && shelves.some((s) => s.ShelfID === next)) {
        setShelfID(next);
        return;
      }
    }
  }, [
    schemeID,
    shelves,
    shelfID,
    placement?.ShelfID,
    placement?.ShelfSchemeID,
    preferredSchemeID,
    fallbackShelfID,
  ]);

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
          onChange={(e) => {
            const next = e.target.value;
            setShelfID(next);
            void (async () => {
              setBusy(true);
              setError(null);
              try {
                const res = await fetch(`/api/books/${encodeURIComponent(bookID)}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    placement: {
                      libraryID: library.LibraryID,
                      shelfID: next.trim() ? next : null,
                    },
                  }),
                });
                const data = (await res.json()) as {
                  book?: BookDetailView;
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
            })();
          }}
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
      {placement ? (
        <div className="book-sheet__placement-actions">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => void remove()}
          >
            {messages.bookPlacementRemove}
          </Button>
        </div>
      ) : null}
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
  onDeleted,
  initialEdit = false,
  initialFocus,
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
  onDeleted?: (bookID: string) => void;
  /** Open already in edit mode (e.g. queue “start reading”). */
  initialEdit?: boolean;
  /** Which section stays open when starting in edit mode. */
  initialFocus?: "reading" | "acquisition" | "main";
}) {
  const titleId = useId();
  const sheetZIndex = useSheetZIndex(true);
  const [book, setBook] = useState<BookDetailView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [panelMode, setPanelMode] = useState<"edit" | null>(
    initialEdit ? "edit" : null,
  );
  const editing = panelMode === "edit";
  const [sheetOpen, setSheetOpen] = useState(() => {
    const focus = initialFocus ?? (initialEdit ? "main" : null);
    const closed = {
      study: false,
      registered: false,
      main: false,
      language: false,
      category: false,
      keywords: false,
      publish: false,
      physical: false,
      acquisition: false,
      reading: false,
      placement: false,
      rating: false,
    };
    if (focus === "reading") {
      return { ...closed, study: true, registered: true, reading: true };
    }
    if (focus === "acquisition") {
      return { ...closed, registered: true, acquisition: true };
    }
    if (focus === "main") {
      return { ...closed, registered: true, main: true };
    }
    return closed;
  });
  function toggleSheetSection(key: keyof typeof sheetOpen) {
    setSheetOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  }
  const [bibForm, setBibForm] = useState<BibForm | null>(null);
  const [readingForm, setReadingForm] = useState<ReadingForm | null>(null);
  const [savingBib, setSavingBib] = useState(false);
  const [savingReading, setSavingReading] = useState(false);
  const [bibError, setBibError] = useState<string | null>(null);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [readingError, setReadingError] = useState<string | null>(null);
  const [queueBusy, setQueueBusy] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [deletingBook, setDeletingBook] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);

  const placementsByLib = useMemo(() => {
    const map = new Map<string, BookPlacementView>();
    const list = book?.Placements ?? [];
    const libraryIDs = new Set(list.map((p) => p.LibraryID));
    for (const libraryID of libraryIDs) {
      const preferred =
        libraryID === activeLibraryID ? activeSchemeID : undefined;
      const picked = pickPlacementForLibrary(list, libraryID, preferred);
      if (picked) map.set(libraryID, picked);
    }
    return map;
  }, [book?.Placements, activeLibraryID, activeSchemeID]);

  const currentShelfSummary = useMemo(() => {
    if (!book) return "";
    const active = placementsByLib.get(activeLibraryID);
    if (active?.ShelfName?.trim()) return active.ShelfName;
    if (
      book.ShelfSchemeID &&
      activeSchemeID &&
      book.ShelfSchemeID === activeSchemeID &&
      book.ShelfName?.trim()
    ) {
      return book.ShelfName;
    }
    if (book.ShelfName?.trim()) return book.ShelfName;
    return messages.bookShelfNone;
  }, [
    book,
    placementsByLib,
    activeLibraryID,
    activeSchemeID,
    messages.bookShelfNone,
  ]);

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
  const savingBibRef = useRef(false);

  const [confirmClose, setConfirmClose] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const requestClose = useCallback(() => {
    if (dirtyRef.current) {
      setConfirmClose(true);
      return;
    }
    onClose();
  }, [onClose]);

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

  function setBib(next: Partial<BibForm>) {
    setBibForm((f) => (f ? { ...f, ...next } : f));
  }

  function applyBook(next: BookDetailView, syncForm = !editing) {
    setBook(next);
    if (syncForm && !savingBibRef.current) {
      setBibForm(toBibForm(next));
      setReadingForm(toReadingForm(next));
    }
    onBookChanged?.(next);
  }

  async function deleteBook() {
    if (!bookID) return;
    setDeletingBook(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${bookID}`, { method: "DELETE" });
      if (!res.ok) {
        setError(messages.bookDeleteError);
        return;
      }
      setConfirmDelete(false);
      onDeleted?.(bookID);
      onClose();
    } catch {
      setError(messages.bookDeleteError);
    } finally {
      setDeletingBook(false);
    }
  }

  async function saveBib() {
    if (!book || !bibForm || savingBibRef.current) return;
    const form = bibForm;
    const current = book;
    if (!form.title.trim()) {
      setBibError(messages.bookTitleRequired);
      return;
    }
    if (!form.author.trim()) {
      setBibError(messages.bookAuthorRequired);
      return;
    }
    savingBibRef.current = true;
    setSavingBib(true);
    setBibError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(current.BookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          titleFa: form.title,
          titleEn: form.titleEn,
          titleOriginal: form.titleOriginal,
          author: form.author,
          translator: form.translator,
          publisher: form.publisher,
          language: form.isTranslation
            ? form.contentLanguage
            : form.originalLanguage,
          originalLanguage: form.originalLanguage,
          sourceLanguage: form.isTranslation ? form.sourceLanguage : "",
          isTranslation: form.isTranslation,
          publishYear: form.publishYear,
          isbn: form.isbn,
          editionNote: form.editionNote,
          description: form.description,
          bookTypeID: form.bookTypeID || undefined,
          workKind: form.workKind,
          coverColor: form.coverColor,
          mainCategoryID: form.mainCategoryID || null,
          subCategoryID: form.subCategoryID || null,
          keywordIDs: form.keywords.map((k) => k.KeywordID),
          genreIDs: form.genreIDs,
          printRun: form.printRun,
          editionNumber: form.editionNumber,
          volumeNumber: form.isMultiVolume ? form.volumeNumber : "",
          totalVolumes: form.isMultiVolume ? form.totalVolumes : "",
          isSetPrice: form.isMultiVolume ? form.isSetPrice : false,
          bookFormat: form.bookFormat,
          bindingType: isDigitalFormat(form.bookFormat) ? "" : form.bindingType,
          isSlipcase: isDigitalFormat(form.bookFormat) ? false : form.isSlipcase,
          trimSize: isDigitalFormat(form.bookFormat) ? "" : form.trimSize,
          pageCount:
            form.bookFormat === "audiobook"
              ? null
              : parseMoneyAmount(form.pageCount),
          chapterCount: parseMoneyAmount(form.chapterCount),
          durationMinutes:
            form.bookFormat === "audiobook"
              ? durationFromParts(form.durationHours, form.durationMins)
              : null,
          coverPriceAmount: tomanToRial(form.coverPriceText),
          purchasePriceAmount: form.isGift
            ? null
            : tomanToRial(form.purchasePriceText),
          isGift: form.isGift,
          giftFrom: form.isGift ? form.giftFrom : "",
          bookstore: form.isGift ? "" : form.bookstore,
          acquiredDate: form.acquiredDate,
          storageLocation: form.storageLocation,
          physicalCondition: form.physicalCondition,
          personalNote: form.personalNote,
          relatedLinks: serializeRelatedLinks(form.relatedLinks),
          ...(normalizeRating(form.userRating) !==
          normalizeRating(current.UserRating)
            ? { userRating: normalizeRating(form.userRating) }
            : {}),
          ...((form.masterpieceTier || "") !== (current.MasterpieceTier || "")
            ? { masterpieceTier: form.masterpieceTier || "" }
            : {}),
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
      savingBibRef.current = false;
      applyBook(data.book, true);
      setPanelMode(null);
    } catch {
      setBibError(messages.bookEditError);
    } finally {
      savingBibRef.current = false;
      setSavingBib(false);
    }
  }

  async function setMasterpiece(next: string) {
    if (!book) return;
    setRatingBusy(true);
    setRatingError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(book.BookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ masterpieceTier: next }),
      });
      const data = (await res.json()) as { book?: BookDetailView };
      if (!res.ok || !data.book) {
        setRatingError(messages.bookRatingError);
        return;
      }
      applyBook(data.book);
    } catch {
      setRatingError(messages.bookRatingError);
    } finally {
      setRatingBusy(false);
    }
  }

  async function rateBook(next: number | null) {
    if (!book) return;
    setRatingBusy(true);
    setRatingError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(book.BookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userRating: normalizeRating(next) }),
      });
      const data = (await res.json()) as { book?: BookDetailView };
      if (!res.ok || !data.book) {
        setRatingError(messages.bookRatingError);
        return;
      }
      applyBook(data.book);
    } catch {
      setRatingError(messages.bookRatingError);
    } finally {
      setRatingBusy(false);
    }
  }

  async function saveReading() {
    if (!book || !readingForm) return;
    setSavingReading(true);
    setReadingError(null);
    try {
      const res = await fetch(`/api/books/${encodeURIComponent(book.BookID)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          characters: readingForm.charactersEnabled
            ? serializeBookCharacters(readingForm.charactersList)
            : "",
        }),
      });
      const data = (await res.json()) as {
        book?: BookDetailView;
        error?: string;
      };
      if (!res.ok || !data.book) {
        setReadingError(messages.bookEditError);
        return;
      }
      applyBook(data.book);
      setPanelMode(null);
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
  const shownCoverPalette = getCoverColor(
    editing && bibForm ? bibForm.coverColor : book?.CoverColor,
  );
  void schemes;

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div
      className="book-sheet"
      role="presentation"
      style={sheetZIndex ? { zIndex: sheetZIndex } : undefined}
    >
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
          <div className="book-sheet__head-actions">
            <button
              type="button"
              className="book-sheet__close book-sheet__action"
              aria-label={messages.bookDetailClose}
              onClick={requestClose}
            >
              <X size={18} strokeWidth={2.4} />
              <span>{messages.bookDetailClose}</span>
            </button>
            <button
              type="button"
              className="book-sheet__close book-sheet__icon-btn"
              aria-label={messages.bookDetailClose}
              onClick={requestClose}
            >
              <X size={22} strokeWidth={2.4} />
            </button>
            {book && bibForm && readingForm ? (
              <button
                type="button"
                className="book-sheet__close book-sheet__action"
                aria-label={messages.bookSheetSave}
                disabled={!editing || savingBib || deletingBook}
                onClick={() => void saveBib()}
              >
                <Save size={18} strokeWidth={2.2} />
                <span>{savingBib ? messages.bookSaving : messages.bookSheetSave}</span>
              </button>
            ) : null}
            {book && bibForm && readingForm ? (
              <button
                type="button"
                className="book-sheet__close book-sheet__icon-btn"
                aria-label={editing ? messages.bookEditBack : messages.bookSheetEdit}
                disabled={savingBib || deletingBook}
                onClick={() => {
                  if (editing) {
                    setBibForm(toBibForm(book));
                    setReadingForm(toReadingForm(book));
                    setBibError(null);
                    setPanelMode(null);
                    return;
                  }
                  setPanelMode("edit");
                  setSheetOpen((prev) => ({
                    ...prev,
                    registered: true,
                    main: true,
                  }));
                }}
              >
                <Pencil size={20} strokeWidth={2.2} />
                <span>{messages.bookSheetEdit}</span>
              </button>
            ) : null}
            {book && bibForm && readingForm ? (
              <button
                type="button"
                className="book-sheet__close book-sheet__icon-btn is-danger"
                aria-label={messages.bookDelete}
                disabled={savingBib || deletingBook}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={20} strokeWidth={2.2} />
                <span>{messages.bookDelete}</span>
              </button>
            ) : null}
          </div>
          <p className="book-sheet__kicker">{messages.bookDetailTitle}</p>
        </header>
        {confirmDelete ? (
          <div
            className="book-sheet__confirm book-sheet__delete-dialog"
            role="alertdialog"
            aria-labelledby={`${titleId}-delete`}
          >
            <p id={`${titleId}-delete`}>{messages.bookDeleteAsk}</p>
            <p>{messages.bookDeleteRemovesInfo}</p>
            <p>{messages.bookDeleteMovesToList}</p>
            <div className="book-sheet__confirm-actions">
              <Button
                type="button"
                size="sm"
                disabled={deletingBook}
                onClick={() => void deleteBook()}
              >
                {messages.bookDelete}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={deletingBook}
                onClick={() => setConfirmDelete(false)}
              >
                {messages.bookDeleteCancel}
              </Button>
            </div>
          </div>
        ) : null}
        {confirmClose ? (
          <div className="book-sheet__confirm" role="alertdialog">
            <p>{messages.bookDiscardConfirm}</p>
            <div className="book-sheet__confirm-actions">
              <Button type="button" size="sm" onClick={onClose}>
                {messages.bookDetailClose}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmClose(false)}
              >
                {messages.bookEditBack}
              </Button>
            </div>
          </div>
        ) : null}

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
                  !coverUrl &&
                    (shownCoverPalette
                      ? cn(
                          `cover-swatch-${shownCoverPalette.id}`,
                          coverInkClass(shownCoverPalette.luminance),
                        )
                      : coverFallbackClass(book)),
                )}
                style={
                  !coverUrl && shownCoverPalette
                    ? { backgroundColor: shownCoverPalette.hex }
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
                      disabled={uploadingCover || savingBib}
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
                <div className="book-sheet__title-row">
                  <h2 id={titleId} className="book-sheet__title">
                    {book.Title}
                  </h2>
                  {editing
                    ? (() => {
                        const total = Number(
                          String(book.TotalVolumes ?? "").replace(/[^\d]/g, ""),
                        );
                        const vol = String(book.VolumeNumber ?? "").trim();
                        if (
                          !(Number.isFinite(total) && total > 1) &&
                          (!vol || vol === "1")
                        ) {
                          return null;
                        }
                        return (
                          <span
                            className="shelf-volume-badge"
                            title={`جلد ${vol || "1"}`}
                          >
                            {vol || "1"}
                          </span>
                        );
                      })()
                    : null}
                  {book.MasterpieceTier ? (
                    <HonorMark
                      tier={book.MasterpieceTier}
                      kind="book"
                      label={honorMarkLabel(
                        "book",
                        book.MasterpieceTier || "",
                        messages,
                      )}
                    />
                  ) : null}
                  {normalizeRating(book.UserRating) !== null ? (
                    <RatingBadge
                      value={book.UserRating}
                      label={messages.bookUserRating}
                    />
                  ) : null}
                  {editing
                    ? (() => {
                        const st = realStatus(book, messages);
                        return (
                          <span
                            className={cn("book-sheet__pill", `is-${st.tone}`)}
                          >
                            {st.text}
                          </span>
                        );
                      })()
                    : null}
                </div>
                {!editing ? (
                  <div className="book-sheet__compact-facts">
                    <div className="book-sheet__compact-names">
                      {book.Author ? (
                        <p className="book-sheet__compact-name">
                          <AuthorLinks names={book.Author} />
                          <span className="book-sheet__compact-tag">
                            {messages.bookAuthor}
                          </span>
                        </p>
                      ) : null}
                      {book.Translator ? (
                        <p className="book-sheet__compact-name">
                          <AuthorLinks names={book.Translator} />
                          <span className="book-sheet__compact-tag">
                            {messages.bookTranslator}
                          </span>
                        </p>
                      ) : null}
                      {book.Publisher ? (
                        <p className="book-sheet__compact-name">
                          <PublisherLinks names={book.Publisher} />
                          <span className="book-sheet__compact-tag">
                            {messages.bookPublisher}
                          </span>
                        </p>
                      ) : null}
                    </div>
                    <p className="book-sheet__compact-shelf">
                      {messages.bookShelf}:{" "}
                      {currentShelfSummary || messages.bookShelfNone}
                    </p>
                    {book.ReadingStartedAt || book.ReadingFinishedAt ? (
                      <p className="book-sheet__compact-dates">
                        {book.ReadingStartedAt && book.ReadingFinishedAt
                          ? `${faDate(book.ReadingStartedAt)} تا ${faDate(book.ReadingFinishedAt)}`
                          : faDate(
                              book.ReadingStartedAt || book.ReadingFinishedAt,
                            )}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <>
                    {book.Author &&
                    !(book.People ?? []).some(
                      (p) => p.Role === "author" || p.Role === "poet",
                    ) ? (
                      <p className="book-sheet__author">
                        <AuthorLinks names={book.Author} />
                      </p>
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
                              <button
                                type="button"
                                className="book-sheet__credit-link"
                                onClick={() =>
                                  openPerson({
                                    personID: person.PersonID,
                                    name: person.Name,
                                  })
                                }
                              >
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
                                    <HonorMark
                                      tier={person.MythicTier}
                                      kind="person"
                                      label={honorMarkLabel(
                                        "person",
                                        person.MythicTier || "",
                                        messages,
                                      )}
                                    />
                                  </span>
                                  <span className="book-sheet__credit-role">
                                    {role}
                                    {person.Role === "translator" ? (
                                      <RatingBadge
                                        className="book-sheet__credit-rating"
                                        value={person.UserRating}
                                        label={messages.entityRating}
                                      />
                                    ) : null}
                                  </span>
                                </span>
                              </button>
                            </li>
                          );
                        })}
                        {book.PublisherInfo ? (
                          <li>
                            <button
                              type="button"
                              className="book-sheet__credit-link"
                              onClick={() =>
                                openPublisher({
                                  publisherID: book.PublisherInfo?.PublisherID,
                                  name: book.PublisherInfo?.Name,
                                })
                              }
                            >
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
                            </button>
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
                    {currentShelfSummary &&
                    currentShelfSummary !== messages.bookShelfNone ? (
                      <p className="book-sheet__shelf-summary">
                        {messages.bookShelf}: {currentShelfSummary}
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            </div>

            <div className="add-book book-sheet__tabs">
              <CollapsibleSection
                title={messages.studyDossier}
                open={sheetOpen.study}
                onToggle={() => toggleSheetSection("study")}
              >
                <BookStudyPanel
                  book={book}
                  messages={messages}
                  onBookChanged={(next) => applyBook(next as BookDetailView)}
                />
              </CollapsibleSection>

              <CollapsibleSection
                title={messages.bookRegisteredDetails}
                open={sheetOpen.registered}
                onToggle={() => toggleSheetSection("registered")}
              >
                {!editing ? (
                  <>
                    <CollapsibleSection
                      title={messages.sectionMain}
                      open={sheetOpen.main}
                      onToggle={() => toggleSheetSection("main")}
                      complete
                    >
                      <BookViewSummary
                        book={book}
                        messages={messages}
                        expanded
                      />
                    </CollapsibleSection>
                    <CollapsibleSection
                      title={messages.sectionLanguage}
                      open={sheetOpen.language}
                      onToggle={() => toggleSheetSection("language")}
                      complete={Boolean(
                        book.IsTranslation || book.Translator,
                      )}
                    >
                      <dl className="book-sheet__view-facts">
                        <div className="book-sheet__view-fact">
                          <dt>{messages.bookOriginalLanguage}</dt>
                          <dd>{book.OriginalLanguage || book.Language}</dd>
                        </div>
                        {book.IsTranslation ? (
                          <>
                            <div className="book-sheet__view-fact">
                              <dt>{messages.bookSourceLanguage}</dt>
                              <dd>{book.SourceLanguage || "—"}</dd>
                            </div>
                            <div className="book-sheet__view-fact">
                              <dt>{messages.bookContentLanguage}</dt>
                              <dd>{book.Language || "—"}</dd>
                            </div>
                          </>
                        ) : null}
                        {book.Translator ? (
                          <div className="book-sheet__view-fact">
                            <dt>{messages.bookTranslator}</dt>
                            <dd>
                              <AuthorLinks names={book.Translator} />
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                    </CollapsibleSection>
                    <CollapsibleSection
                      title={messages.bookQueueSection}
                      open={sheetOpen.reading}
                      onToggle={() => toggleSheetSection("reading")}
                    >
                      <div className="book-sheet__queues">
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
                      </div>
                    </CollapsibleSection>
                    {ownerLibraries.length > 0 ? (
                      <CollapsibleSection
                        title={messages.bookPlacementTitle}
                        open={sheetOpen.placement}
                        onToggle={() => toggleSheetSection("placement")}
                      >
                        <div className="book-sheet__placements">
                          {ownerLibraries.map((lib) => (
                            <PlacementRow
                              key={lib.LibraryID}
                              library={lib}
                              placement={
                                placementsByLib.get(lib.LibraryID) ??
                                pickPlacementForLibrary(
                                  book.Placements,
                                  lib.LibraryID,
                                  lib.LibraryID === activeLibraryID
                                    ? activeSchemeID
                                    : undefined,
                                )
                              }
                              preferredSchemeID={
                                lib.LibraryID === activeLibraryID
                                  ? activeSchemeID
                                  : undefined
                              }
                              fallbackShelfID={
                                lib.LibraryID === activeLibraryID ||
                                lib.LibraryID === book.LibraryID
                                  ? book.ShelfID
                                  : null
                              }
                              initialShelves={
                                lib.LibraryID === activeLibraryID
                                  ? initialShelves
                                  : undefined
                              }
                              messages={messages}
                              bookID={book.BookID}
                              onUpdated={applyBook}
                            />
                          ))}
                        </div>
                      </CollapsibleSection>
                    ) : null}
                    <CollapsibleSection
                      title={messages.bookUserRating}
                      open={sheetOpen.rating}
                      onToggle={() => toggleSheetSection("rating")}
                    >
                      <div className="book-sheet__rating">
                        <p className="book-lang__hint">
                          {messages.bookUserRatingHint}
                        </p>
                        <RatingWithHonor
                          honor={
                            <HonorPicker
                              title={messages.bookHonorTitle}
                              value={book.MasterpieceTier || ""}
                              scoreLabel={messages.bookHonorScore}
                              goldLabel={messages.bookHonorGold}
                              silverLabel={messages.bookHonorSilver}
                              bronzeLabel={messages.bookHonorBronze}
                              disabled={ratingBusy}
                              onChange={(next) => void setMasterpiece(next)}
                            />
                          }
                        >
                          <BookRating
                            value={normalizeRating(book.UserRating)}
                            disabled={ratingBusy}
                            clearLabel={messages.bookUserRatingClear}
                            onChange={(next) => void rateBook(next)}
                          />
                        </RatingWithHonor>
                        {ratingError ? (
                          <p className="book-sheet__inline-error">{ratingError}</p>
                        ) : null}
                      </div>
                    </CollapsibleSection>
                  </>
                ) : bibForm ? (
                  <fieldset className="save-lock" disabled={savingBib}>
                    <CollapsibleSection
                      title={messages.sectionMain}
                      open={sheetOpen.main}
                      onToggle={() => toggleSheetSection("main")}
                      complete={Boolean(
                        bibForm.title.trim() && bibForm.author.trim(),
                      )}
                    >
                      <div className="book-sheet__edit-grid">
                        <div className="book-sheet__edit-row">
                          <Label>{messages.bookTitleFa}</Label>
                          <Input
                            value={bibForm.title}
                            disabled={savingBib}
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
                            disabled={savingBib}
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
                          disabled={savingBib}
                          onChange={(e) =>
                            setBibForm((f) =>
                              f
                                ? { ...f, titleOriginal: e.target.value }
                                : f,
                            )
                          }
                        />
                      </div>
                      <div className="book-sheet__edit-row">
                        <Label htmlFor="sheet-author">
                          {messages.bookAuthor}
                        </Label>
                        <NamePicker
                          id="sheet-author"
                          source="people"
                          multiple
                          value={bibForm.author}
                          disabled={savingBib}
                          placeholder="جستجو در اشخاص یا افزودن…"
                          onChange={(author) => setBib({ author })}
                        />
                      </div>
                      <div className="book-sheet__edit-row">
                        <Label>{messages.bookWorkKind}</Label>
                        <BookTypeSelect
                          value={bibForm.bookTypeID}
                          fallbackCode={bibForm.workKind}
                          disabled={savingBib}
                          placeholder={messages.bookWorkKindPlaceholder}
                          searchPlaceholder={messages.bookWorkKindSearch}
                          emptyLabel={messages.bookWorkKindEmpty}
                          onChange={(bookTypeID) =>
                            setBibForm((f) =>
                              f ? { ...f, bookTypeID, workKind: "" } : f,
                            )
                          }
                        />
                      </div>
                      <div className="book-sheet__edit-row">
                        <Label>{messages.bookDescription}</Label>
                        <textarea
                          className="book-sheet__textarea"
                          rows={4}
                          value={bibForm.description}
                          disabled={savingBib}
                          onChange={(e) =>
                            setBibForm((f) =>
                              f ? { ...f, description: e.target.value } : f,
                            )
                          }
                        />
                      </div>
                    </CollapsibleSection>

                    <CollapsibleSection
                      title={messages.sectionLanguage}
                      open={sheetOpen.language}
                      onToggle={() => toggleSheetSection("language")}
                    >
                      <BookLanguageFields
                        messages={messages}
                        disabled={savingBib}
                        values={{
                          isTranslation: bibForm.isTranslation,
                          originalLanguage: bibForm.originalLanguage,
                          sourceLanguage: bibForm.sourceLanguage,
                          contentLanguage: bibForm.contentLanguage,
                          translator: bibForm.translator,
                        }}
                        onChange={(next) =>
                          setBibForm((f) => (f ? { ...f, ...next } : f))
                        }
                        translatorPeople={(book.People ?? [])
                          .filter((p) => p.Role === "translator")
                          .map((p) => ({
                            PersonID: p.PersonID,
                            Name: p.Name,
                            UserRating: p.UserRating ?? null,
                          }))}
                        onTranslatorRated={(personID, rating) => {
                          setBook((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  People: (prev.People ?? []).map((p) =>
                                    p.PersonID === personID
                                      ? { ...p, UserRating: rating }
                                      : p,
                                  ),
                                }
                              : prev,
                          );
                        }}
                      />
                    </CollapsibleSection>

                    <CollapsibleSection
                      title={messages.sectionCategory}
                      open={sheetOpen.category}
                      onToggle={() => toggleSheetSection("category")}
                    >
                      <BookExtraEditFields
                        section="category"
                        form={bibForm}
                        disabled={savingBib}
                        messages={messages}
                        onChange={setBib}
                      />
                    </CollapsibleSection>

                    <CollapsibleSection
                      title={messages.sectionKeywords}
                      open={sheetOpen.keywords}
                      onToggle={() => toggleSheetSection("keywords")}
                    >
                      <BookExtraEditFields
                        section="keywords"
                        form={bibForm}
                        disabled={savingBib}
                        messages={messages}
                        onChange={setBib}
                      />
                    </CollapsibleSection>

                    <CollapsibleSection
                      title={messages.sectionPublish}
                      open={sheetOpen.publish}
                      onToggle={() => toggleSheetSection("publish")}
                    >
                      <div className="book-sheet__edit-grid">
                        <div className="book-sheet__edit-row">
                          <Label htmlFor="sheet-publisher">
                            {messages.bookPublisher}
                          </Label>
                          <NamePicker
                            id="sheet-publisher"
                            source="publishers"
                            value={bibForm.publisher}
                            disabled={savingBib}
                            placeholder="جستجو در ناشران یا افزودن…"
                            onChange={(publisher) => setBib({ publisher })}
                          />
                        </div>
                        <div className="book-sheet__edit-row">
                          <Label>{messages.bookYear}</Label>
                          <Input
                            value={bibForm.publishYear}
                            disabled={savingBib}
                            onChange={(e) =>
                              setBibForm((f) =>
                                f ? { ...f, publishYear: e.target.value } : f,
                              )
                            }
                          />
                        </div>
                        <div className="book-sheet__edit-row">
                          <Label>{messages.bookIsbn}</Label>
                          <Input
                            value={bibForm.isbn}
                            disabled={savingBib}
                            onChange={(e) =>
                              setBibForm((f) =>
                                f ? { ...f, isbn: e.target.value } : f,
                              )
                            }
                          />
                        </div>
                      </div>
                      <BookExtraEditFields
                        section="publish"
                        form={bibForm}
                        disabled={savingBib}
                        messages={messages}
                        onChange={setBib}
                        setPriceLocked={!!book.SetPriceLocked}
                        bookID={book.BookID}
                        libraryID={book.LibraryID}
                        onVolumesCompleted={() => {
                          void fetch(
                            `/api/books/${encodeURIComponent(book.BookID)}`,
                          )
                            .then((res) => res.json())
                            .then((data: { book?: BookDetailView }) => {
                              if (!data.book) return;
                              setBook(data.book);
                              setBibForm(toBibForm(data.book));
                            })
                            .catch(() => undefined);
                        }}
                      />
                    </CollapsibleSection>

                    <CollapsibleSection
                      title={messages.sectionPhysical}
                      open={sheetOpen.physical}
                      onToggle={() => toggleSheetSection("physical")}
                    >
                      <BookExtraEditFields
                        section="physical"
                        form={bibForm}
                        disabled={savingBib}
                        messages={messages}
                        onChange={setBib}
                      />
                    </CollapsibleSection>

                    <CollapsibleSection
                      title={messages.sectionAcquisition}
                      open={sheetOpen.acquisition}
                      onToggle={() => toggleSheetSection("acquisition")}
                    >
                      <BookExtraEditFields
                        section="acquisition"
                        form={bibForm}
                        disabled={savingBib}
                        messages={messages}
                        onChange={setBib}
                        setPriceLocked={!!book.SetPriceLocked}
                        isSetPrice={!!book.IsSetPrice}
                      />
                    </CollapsibleSection>

                    <CollapsibleSection
                      title={messages.bookQueueSection}
                      open={sheetOpen.reading}
                      onToggle={() => toggleSheetSection("reading")}
                    >
                      <div className="book-sheet__queues">
                        <label className="book-sheet__queue-toggle">
                          <input
                            type="checkbox"
                            disabled={queueBusy || savingBib}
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
                            disabled={queueBusy || savingBib}
                            checked={book.PurchaseQueuePriority !== null}
                            onChange={(e) =>
                              void toggleQueue("purchaseQueue", e.target.checked)
                            }
                          />
                          {messages.bookDetailInPurchaseQueue}
                        </label>
                      </div>
                    </CollapsibleSection>

                    {ownerLibraries.length > 0 ? (
                      <CollapsibleSection
                        title={messages.bookPlacementTitle}
                        open={sheetOpen.placement}
                        onToggle={() => toggleSheetSection("placement")}
                      >
                        <div className="book-sheet__placements">
                          {ownerLibraries.map((lib) => (
                            <PlacementRow
                              key={lib.LibraryID}
                              library={lib}
                              placement={
                                placementsByLib.get(lib.LibraryID) ??
                                pickPlacementForLibrary(
                                  book.Placements,
                                  lib.LibraryID,
                                  lib.LibraryID === activeLibraryID
                                    ? activeSchemeID
                                    : undefined,
                                )
                              }
                              preferredSchemeID={
                                lib.LibraryID === activeLibraryID
                                  ? activeSchemeID
                                  : undefined
                              }
                              fallbackShelfID={
                                lib.LibraryID === activeLibraryID ||
                                lib.LibraryID === book.LibraryID
                                  ? book.ShelfID
                                  : null
                              }
                              initialShelves={
                                lib.LibraryID === activeLibraryID
                                  ? initialShelves
                                  : undefined
                              }
                              messages={messages}
                              bookID={book.BookID}
                              onUpdated={applyBook}
                            />
                          ))}
                        </div>
                      </CollapsibleSection>
                    ) : null}

                    <CollapsibleSection
                      title={messages.bookUserRating}
                      open={sheetOpen.rating}
                      onToggle={() => toggleSheetSection("rating")}
                    >
                      <div className="book-sheet__rating">
                        <p className="book-lang__hint">
                          {messages.bookUserRatingHint}
                        </p>
                        <RatingWithHonor
                          honor={
                            <HonorPicker
                              title={messages.bookHonorTitle}
                              value={bibForm.masterpieceTier}
                              scoreLabel={messages.bookHonorScore}
                              goldLabel={messages.bookHonorGold}
                              silverLabel={messages.bookHonorSilver}
                              bronzeLabel={messages.bookHonorBronze}
                              disabled={savingBib}
                              onChange={(masterpieceTier) =>
                                setBib({ masterpieceTier })
                              }
                            />
                          }
                        >
                          <BookRating
                            value={bibForm.userRating}
                            disabled={savingBib}
                            clearLabel={messages.bookUserRatingClear}
                            onChange={(next) => setBib({ userRating: next })}
                          />
                        </RatingWithHonor>
                      </div>
                    </CollapsibleSection>

                    {book.EnrichmentSource.trim() ? (
                      <p className="book-sheet__source">
                        {messages.bookLookupSource}: {book.EnrichmentSource}
                      </p>
                    ) : null}
                    {bibError ? (
                      <p className="book-sheet__inline-error">{bibError}</p>
                    ) : null}
                  </fieldset>
                ) : null}
              </CollapsibleSection>
            </div>

          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}