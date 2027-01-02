import {
  pgTable,
  text,
  integer,
  boolean,
  doublePrecision,
  customType,
} from "drizzle-orm/pg-core";

/**
 * Auth + libraries + shelf schemes + shelves + catalog + lending.
 * Column names are PascalCase per project convention.
 */
export const users = pgTable("Users", {
  UserID: text("UserID").primaryKey(),
  Email: text("Email").notNull().unique(),
  PasswordHash: text("PasswordHash").notNull(),
  DisplayName: text("DisplayName").notNull(),
  IsActive: boolean("IsActive").notNull().default(true),
  MustChangePassword: boolean("MustChangePassword")
    .notNull()
    .default(true),
  TempPasswordExpiresAt: text("TempPasswordExpiresAt"),
  /** Soft reputation score (starts at 100). */
  ReputationScore: integer("ReputationScore").notNull().default(100),
  Role: text("Role").notNull().default("user"),
  ThemeKey: text("ThemeKey").notNull().default("library"),
  FullName: text("FullName").notNull().default(""),
  MobileNumber: text("MobileNumber").notNull().default(""),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/** LibraryAccessLevel: private | restricted | public */
export const libraries = pgTable("Libraries", {
  LibraryID: text("LibraryID").primaryKey(),
  OwnerUserID: text("OwnerUserID")
    .notNull()
    .references(() => users.UserID),
  Name: text("Name").notNull(),
  NameModerationStatus: text("NameModerationStatus").notNull().default("ok"),
  AccessLevel: text("AccessLevel").notNull().default("private"),
  IsDefault: boolean("IsDefault").notNull().default(false),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const SHELF_SCHEME_KINDS = [
  "publication_date",
  "subject_genre",
  "author",
  "author_auto",
  "publisher_auto",
  "book_group_type",
  "color_appearance",
  "custom",
] as const;
export type ShelfSchemeKind = (typeof SHELF_SCHEME_KINDS)[number];

export const shelfSchemes = pgTable("ShelfSchemes", {
  ShelfSchemeID: text("ShelfSchemeID").primaryKey(),
  LibraryID: text("LibraryID")
    .notNull()
    .references(() => libraries.LibraryID),
  Name: text("Name").notNull(),
  SchemeKind: text("SchemeKind").notNull().default("custom"),
  IsDefault: boolean("IsDefault").notNull().default(false),
  GridColumns: integer("GridColumns").notNull().default(1),
  GridRows: integer("GridRows").notNull().default(0),
  /** When true, dense spine view may paint the book cover as the spine background. */
  UseCoverImageOnSpine: boolean("UseCoverImageOnSpine").notNull().default(true),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const shelves = pgTable("Shelves", {
  ShelfID: text("ShelfID").primaryKey(),
  ShelfSchemeID: text("ShelfSchemeID")
    .notNull()
    .references(() => shelfSchemes.ShelfSchemeID),
  Name: text("Name").notNull(),
  SortOrder: integer("SortOrder").notNull().default(0),
  IsLocked: boolean("IsLocked").notNull().default(false),
  IsActive: boolean("IsActive").notNull().default(true),
  /**
   * Free mixed layout for this shelf: ordered blocks with
   * Orientation horizontal|vertical and BookIDs (not pixel coords).
   */
  LayoutJson: text("LayoutJson").notNull().default("{\"Version\":1,\"Blocks\":[]}"),
  /** spine | list — display mode for this shelf. */
  ViewMode: text("ViewMode").notNull().default("spine"),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/**
 * Reading status values — keep in sync with READING_STATUSES in book-catalogs.
 * `abandoned` = نیمه‌تمام, `paused` = متوقف.
 */
export const BOOK_READING_STATUSES = [
  "unread",
  "reading",
  "read",
  "abandoned",
  "paused",
] as const;
export type BookReadingStatus = (typeof BOOK_READING_STATUSES)[number];

/**
 * Legacy WorkKind string codes still found on older Books rows.
 * Canonical types live in BookTypes (BookTypeTitle / BookTypeDescription).
 */
export const BOOK_WORK_KINDS = [
  "general",
  "novel",
  "short_stories",
  "poetry_divan",
  "reference",
  "textbook",
  "specialized",
  "fine",
  "manuscript",
  "collection",
  "other",
  "poetry",
  "play",
  "screenplay",
  "essay",
  // Seed BookTypeCode values (also stored in WorkKind for compatibility)
  "novel_story",
  "educational_science",
  "philosophy_thought",
  "history_social",
  "nonfiction_lit",
  "reference_encyclopedia",
] as const;
export type BookWorkKind = (typeof BOOK_WORK_KINDS)[number];

/**
 * Book type / نوع اثر — form/nature taxonomy (independent of subject/language).
 * Title + Description are separate fields; IsOther rows always sort last in pickers.
 */
export const bookTypes = pgTable("BookTypes", {
  BookTypeID: text("BookTypeID").primaryKey(),
  BookTypeTitle: text("BookTypeTitle").notNull(),
  BookTypeDescription: text("BookTypeDescription").notNull().default(""),
  /** Stable code mirrored into Books.WorkKind for legacy readers. */
  BookTypeCode: text("BookTypeCode").notNull(),
  IsOther: boolean("IsOther").notNull().default(false),
  IsActive: boolean("IsActive").notNull().default(true),
  /** Admin display order among unused types (usage sort overrides this). */
  SortOrder: integer("SortOrder").notNull().default(0),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/**
 * Books row = owned edition (UserBook) with denormalized Work + Edition fields.
 * Logical layers:
 * - Work: Title*, Author, TitleOriginal, WorkKind/BookTypeID, OriginalLanguage, PrimaryCategory, Genres/Topics/Keywords
 * - Edition: Publisher, Translator, ISBN, PublishYear, languages, format/physical, cover price
 * - UserBook: acquisition, purchase price, storage, condition, personal note
 * - Reading: denormalized active record; full history in ReadingRecords
 */
export const books = pgTable("Books", {
  BookID: text("BookID").primaryKey(),
  LibraryID: text("LibraryID")
    .notNull()
    .references(() => libraries.LibraryID),
  /**
   * Shared identity for multiple editions of the same work.
   * Defaults to BookID when the book is the first/only edition.
   */
  WorkID: text("WorkID").notNull().default(""),
  Title: text("Title").notNull(),
  /** Persian display title (mirrors Title when set). */
  TitleFa: text("TitleFa").notNull().default(""),
  TitleEn: text("TitleEn").notNull().default(""),
  /** Original-language title of the work (عنوان اصلی اثر). */
  TitleOriginal: text("TitleOriginal").notNull().default(""),
  Author: text("Author").notNull().default(""),
  Publisher: text("Publisher").notNull().default(""),
  Translator: text("Translator").notNull().default(""),
  ISBN: text("ISBN").notNull().default(""),
  PublishYear: text("PublishYear").notNull().default(""),
  /**
   * Content language of this edition (ISO 639-1).
   * Kept as `Language` for backward compatibility with earlier rows.
   */
  Language: text("Language").notNull().default("fa"),
  /** Original language of the work (ISO 639-1). */
  OriginalLanguage: text("OriginalLanguage").notNull().default("fa"),
  /** Language the translator worked from (ISO 639-1); empty when not a translation. */
  SourceLanguage: text("SourceLanguage").notNull().default(""),
  /** Whether this edition is a translation of the work. */
  IsTranslation: boolean("IsTranslation")
    .notNull()
    .default(false),
  EditionNote: text("EditionNote").notNull().default(""),
  Description: text("Description").notNull().default(""),
  /** FK to BookTypes; empty string when unset (legacy rows may rely on WorkKind alone). */
  BookTypeID: text("BookTypeID").notNull().default(""),
  /** Denormalized BookTypeCode / legacy work-kind slug. */
  WorkKind: text("WorkKind").notNull().default("general"),
  /** Subject main category FK (دسته‌بندی اصلی) — independent of WorkKind/BookType. */
  MainCategoryID: text("MainCategoryID"),
  /** Subject subcategory FK (دسته‌بندی فرعی); parent must be MainCategoryID. */
  SubCategoryID: text("SubCategoryID"),
  /** Legacy free-text primary category title (kept in sync with MainCategory Title). */
  PrimaryCategory: text("PrimaryCategory").notNull().default(""),
  /** JSON string array of genre values. */
  GenresJson: text("GenresJson").notNull().default("[]"),
  /** JSON string array of free-form topics. */
  TopicsJson: text("TopicsJson").notNull().default("[]"),
  /** JSON string array of free-form keywords. */
  KeywordsJson: text("KeywordsJson").notNull().default("[]"),
  /** Print run / نوبت چاپ. */
  PrintRun: text("PrintRun").notNull().default(""),
  /** Edition number / شماره ویرایش. */
  EditionNumber: text("EditionNumber").notNull().default(""),
  VolumeNumber: text("VolumeNumber").notNull().default(""),
  TotalVolumes: text("TotalVolumes").notNull().default(""),
  /**
   * When true on volume 1 of a multi-volume set, CoverPriceAmount is the
   * set/series price shared by later volumes (shown read-only there).
   */
  IsSetPrice: boolean("IsSetPrice").notNull().default(false),
  /** Cover list price (numeric minor units / whole IRR). */
  CoverPriceAmount: integer("CoverPriceAmount"),
  CoverPriceCurrency: text("CoverPriceCurrency").notNull().default("IRR"),
  /** Format: print | ebook | audiobook. */
  BookFormat: text("BookFormat").notNull().default("print"),
  /** Binding: paperback | hardcover. */
  BindingType: text("BindingType").notNull().default("paperback"),
  /** True when the printed copy is a slipcase / boxed set (قابدار). */
  IsSlipcase: boolean("IsSlipcase").notNull().default(false),
  TrimSize: text("TrimSize").notNull().default(""),
  PageCount: integer("PageCount"),
  /** Audiobook length in minutes. */
  DurationMinutes: integer("DurationMinutes"),
  /** Acquisition date ISO `YYYY-MM-DD`. */
  AcquiredDate: text("AcquiredDate").notNull().default(""),
  PurchasePriceAmount: integer("PurchasePriceAmount"),
  PurchasePriceCurrency: text("PurchasePriceCurrency").notNull().default("IRR"),
  /** Bookstore / purchase source name (links to Bookstores by name). */
  Bookstore: text("Bookstore").notNull().default(""),
  /** True when the book was received as a gift (disables purchase price / bookstore). */
  IsGift: boolean("IsGift").notNull().default(false),
  /** Gift giver name when IsGift is true. */
  GiftFrom: text("GiftFrom").notNull().default(""),
  StorageLocation: text("StorageLocation").notNull().default(""),
  PhysicalCondition: text("PhysicalCondition").notNull().default(""),
  PersonalNote: text("PersonalNote").notNull().default(""),
  /** JSON array of { Label, Url } related links. */
  RelatedLinks: text("RelatedLinks").notNull().default("[]"),
  /** Active reading window — ISO dates, independent of CreatedDateTime. */
  ReadingStartedAt: text("ReadingStartedAt").notNull().default(""),
  ReadingFinishedAt: text("ReadingFinishedAt").notNull().default(""),
  ReadingProgressPercent: integer("ReadingProgressPercent").notNull().default(0),
  ReadingNotes: text("ReadingNotes").notNull().default(""),
  Quotes: text("Quotes").notNull().default(""),
  Characters: text("Characters").notNull().default(""),
  PlotSummary: text("PlotSummary").notNull().default(""),
  ReaderTakeaways: text("ReaderTakeaways").notNull().default(""),
  LastingImpression: text("LastingImpression").notNull().default(""),
  PersonalEvaluation: text("PersonalEvaluation").notNull().default(""),
  ChapterCount: integer("ChapterCount"),
  /** Study dossier analysis: intro/main subject, core idea, critique, conclusion. */
  StudyIntro: text("StudyIntro").notNull().default(""),
  CoreIdea: text("CoreIdea").notNull().default(""),
  StudyCritique: text("StudyCritique").notNull().default(""),
  StudyConclusion: text("StudyConclusion").notNull().default(""),
  CoverPath: text("CoverPath"),
  /** Palette id from cover-colors catalog; spine/face fallback when no photo. */
  CoverColor: text("CoverColor").notNull().default(""),
  EnrichmentSource: text("EnrichmentSource").notNull().default(""),
  ShelfID: text("ShelfID"),
  ReadingStatus: text("ReadingStatus").notNull().default("unread"),
  /** User rating 0–10 in 0.5 steps; null = unrated. */
  UserRating: doublePrecision("UserRating"),
  /** شاهکار: "" | gold | silver | bronze. Empty means score only. */
  MasterpieceTier: text("MasterpieceTier").notNull().default(""),
  /** Reading queue priority; null = not in reading queue. */
  QueuePriority: integer("QueuePriority"),
  /** Purchase queue priority; null = not in purchase queue. */
  PurchaseQueuePriority: integer("PurchaseQueuePriority"),
  /** When set, book left the purchase queue as bought. */
  PurchasedDateTime: text("PurchasedDateTime"),
  IsActive: boolean("IsActive").notNull().default(true),
  /**
   * Second delete. The row stays in the database, but the book is hidden
   * from the owner's deleted-books list and from every library view.
   */
  Purged: boolean("Purged").notNull().default(false),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/**
 * Historical reading sessions for a book.
 * UI currently edits the active (IsActive=1) row; multiple rows are supported.
 */
export const readingRecords = pgTable("ReadingRecords", {
  ReadingRecordID: text("ReadingRecordID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  Status: text("Status").notNull().default("unread"),
  StartedAt: text("StartedAt").notNull().default(""),
  FinishedAt: text("FinishedAt").notNull().default(""),
  ProgressPercent: integer("ProgressPercent").notNull().default(0),
  /** 0–10 in 0.5 steps; null = unrated. */
  Rating: doublePrecision("Rating"),
  Notes: text("Notes").notNull().default(""),
  Quotes: text("Quotes").notNull().default(""),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/** Content structure node (book/part/chapter/topic/idea/...); ParentEntryID builds the hierarchy. */
export const bookContentEntries = pgTable("BookContentEntries", {
  BookContentEntryID: text("BookContentEntryID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  ParentEntryID: text("ParentEntryID"),
  Title: text("Title").notNull(),
  /** Free-form node kind; UI suggests book/part/chapter/topic/idea/supplement. */
  EntryType: text("EntryType").notNull().default(""),
  ChapterNumber: text("ChapterNumber").notNull().default(""),
  PageFrom: text("PageFrom").notNull().default(""),
  PageTo: text("PageTo").notNull().default(""),
  Summary: text("Summary").notNull().default(""),
  Notes: text("Notes").notNull().default(""),
  SortOrder: integer("SortOrder").notNull().default(0),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/** Reader note on a book; optionally linked to one content map entry. */
export const bookNotes = pgTable("BookNotes", {
  BookNoteID: text("BookNoteID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  BookContentEntryID: text("BookContentEntryID"),
  Title: text("Title").notNull().default(""),
  Body: text("Body").notNull().default(""),
  NoteType: text("NoteType").notNull().default(""),
  Description: text("Description").notNull().default(""),
  PageFrom: text("PageFrom").notNull().default(""),
  PageTo: text("PageTo").notNull().default(""),
  SortOrder: integer("SortOrder").notNull().default(0),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/** Quote saved from a book. */
export const bookQuotes = pgTable("BookQuotes", {
  BookQuoteID: text("BookQuoteID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  /** quote | aphorism | proverb | poem */
  QuoteType: text("QuoteType").notNull().default("quote"),
  Title: text("Title").notNull().default(""),
  BookContentEntryID: text("BookContentEntryID"),
  Text: text("Text").notNull(),
  PageNumber: text("PageNumber").notNull().default(""),
  PageTo: text("PageTo").notNull().default(""),
  PersonalNote: text("PersonalNote").notNull().default(""),
  SortOrder: integer("SortOrder").notNull().default(0),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});
/** Character appearing in a specific book (not shared across books). */
export const bookCharacters = pgTable("BookCharacters", {
  BookCharacterID: text("BookCharacterID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  /** character | person | place | event | concept | theory | organization | work */
  ElementType: text("ElementType").notNull().default("character"),
  Name: text("Name").notNull(),
  AlternateName: text("AlternateName").notNull().default(""),
  Gender: text("Gender").notNull().default(""),
  Age: text("Age").notNull().default(""),
  Nationality: text("Nationality").notNull().default(""),
  Residence: text("Residence").notNull().default(""),
  Occupation: text("Occupation").notNull().default(""),
  Role: text("Role").notNull().default(""),
  Notes: text("Notes").notNull().default(""),
  SortOrder: integer("SortOrder").notNull().default(0),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});
/** Cross-link between study items of one book (node↔node, element↔node, note/quote↔element). */
export const bookStudyLinks = pgTable("BookStudyLinks", {
  BookStudyLinkID: text("BookStudyLinkID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  SourceKind: text("SourceKind").notNull(),
  SourceID: text("SourceID").notNull(),
  TargetKind: text("TargetKind").notNull(),
  TargetID: text("TargetID").notNull(),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/**
 * Per-library shelf placement for a book.
 * A book owned in one library can appear on shelves of other libraries the owner controls.
 */
export const bookPlacements = pgTable("BookPlacements", {
  BookPlacementID: text("BookPlacementID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  LibraryID: text("LibraryID")
    .notNull()
    .references(() => libraries.LibraryID),
  ShelfID: text("ShelfID"),
  SortOrder: integer("SortOrder").notNull().default(0),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const PERSON_KINDS = [
  "author",
  "poet",
  "translator",
  "playwright",
  "screenwriter",
  "philosopher",
  "literary_critic",
  "historian",
  "sociologist",
  "psychologist",
  "composer",
  "traveler",
  "corrector",
  "compiler",
  "editor",
  "other",
] as const;
export type PersonKind = (typeof PERSON_KINDS)[number];

/** Personal directory of people (authors, poets, translators…). */
export const people = pgTable("People", {
  PersonID: text("PersonID").primaryKey(),
  OwnerUserID: text("OwnerUserID")
    .notNull()
    .references(() => users.UserID),
  /** Full display name (primary). */
  Name: text("Name").notNull(),
  /** Normalized match keys of every name field, encoded as `|k1|k2|`. */
  NameKeys: text("NameKeys").notNull().default(""),
  /** Persian writing (mirrors Name when set). */
  NameFa: text("NameFa").notNull().default(""),
  /** Latin / English name. */
  NameEn: text("NameEn").notNull().default(""),
  /** Original-script name (legacy; kept for older rows). */
  NameOriginal: text("NameOriginal").notNull().default(""),
  /** Primary role (first of Roles) for filters / legacy. */
  PersonKind: text("PersonKind").notNull().default("author"),
  /** JSON string array of PersonKind values. */
  Roles: text("Roles").notNull().default("[]"),
  /** ISO 3166-1 alpha-2; default IR. */
  Nationality: text("Nationality").notNull().default("IR"),
  BirthYearGregorian: integer("BirthYearGregorian"),
  BirthYearJalali: integer("BirthYearJalali"),
  BirthYearHijri: integer("BirthYearHijri"),
  /** When true, BirthYearGregorian is a BCE magnitude and is not converted. */
  BirthIsBeforeChrist: boolean("BirthIsBeforeChrist").notNull().default(false),
  /** Place of birth (free text). */
  BirthPlace: text("BirthPlace").notNull().default(""),
  /**
   * Death date: Gregorian year (`980`) or ISO date (`0980-01-01` / `2020-05-01`).
   * Empty when unknown / still living.
   */
  DeathDate: text("DeathDate").notNull().default(""),
  DeathYearHijri: integer("DeathYearHijri"),
  /** When true, DeathDate is a BCE magnitude and is not converted. */
  DeathIsBeforeChrist: boolean("DeathIsBeforeChrist").notNull().default(false),
  DeathPlace: text("DeathPlace").notNull().default(""),
  /** ISO country for residence (optional). */
  ResidenceCountry: text("ResidenceCountry").notNull().default(""),
  /** City / locality for residence (optional). */
  ResidenceCity: text("ResidenceCity").notNull().default(""),
  /** Composed residence label (country + city, or BirthPlace fallback). */
  Residence: text("Residence").notNull().default(""),
  /** JSON string array of awards won. */
  Awards: text("Awards").notNull().default("[]"),
  /** JSON string array of titles / epithets. */
  Titles: text("Titles").notNull().default("[]"),
  /** JSON string array of work titles (catalog works, not library copies). */
  Works: text("Works").notNull().default("[]"),
  /** JSON array of { Label, Url } related links (podcasts, etc.). */
  RelatedLinks: text("RelatedLinks").notNull().default("[]"),
  /** Shared mythic tier for legends: gold | silver | bronze | "". */
  MythicTier: text("MythicTier").notNull().default(""),
  BirthCountry: text("BirthCountry").notNull().default(""),
  BirthCity: text("BirthCity").notNull().default(""),
  DeathCountry: text("DeathCountry").notNull().default(""),
  DeathCity: text("DeathCity").notNull().default(""),
  Notes: text("Notes").notNull().default(""),
  PhotoPath: text("PhotoPath"),
  /** User rating 0–10 in 0.5 steps; null = unrated. */
  UserRating: doublePrecision("UserRating"),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const publishers = pgTable("Publishers", {
  PublisherID: text("PublisherID").primaryKey(),
  /** Creator; shared records are editable only by their creator. */
  OwnerUserID: text("OwnerUserID")
    .notNull()
    .references(() => users.UserID),
  Name: text("Name").notNull(),
  /** Latin / English name — same role as People.NameEn. */
  NameEn: text("NameEn").notNull().default(""),
  NameKeys: text("NameKeys").notNull().default(""),
  Notes: text("Notes").notNull().default(""),
  RelatedLinks: text("RelatedLinks").notNull().default("[]"),
  /** JSON catalog works: title, publisher, translator. Not library copies. */
  Works: text("Works").notNull().default("[]"),
  PhotoPath: text("PhotoPath"),
  /** User rating 0–10 in 0.5 steps; null = unrated. */
  UserRating: doublePrecision("UserRating"),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/** Shared directory of bookstores / purchase sources. */
export const bookstores = pgTable("Bookstores", {
  BookstoreID: text("BookstoreID").primaryKey(),
  /** Creator; shared records are editable only by their creator. */
  OwnerUserID: text("OwnerUserID")
    .notNull()
    .references(() => users.UserID),
  Name: text("Name").notNull(),
  NameKeys: text("NameKeys").notNull().default(""),
  Notes: text("Notes").notNull().default(""),
  PhotoPath: text("PhotoPath"),
  Address: text("Address").notNull().default(""),
  /** Online channel available (can be true together with IsInPerson). */
  IsOnline: boolean("IsOnline").notNull().default(false),
  /** Physical / in-person channel (can be true together with IsOnline). */
  IsInPerson: boolean("IsInPerson").notNull().default(true),
  /** User rating 0–10 in 0.5 steps; null = unrated. */
  UserRating: doublePrecision("UserRating"),
  IsBuiltin: boolean("IsBuiltin").notNull().default(false),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});


/**
 * Subject taxonomy (ژانر/موضوع) — hierarchical via ParentCategoryID.
 * UI currently exposes two levels (main / sub); deeper parents are allowed for later.
 * Independent of Book Type / WorkKind.
 */
export const categories = pgTable("Categories", {
  CategoryID: text("CategoryID").primaryKey(),
  Title: text("Title").notNull(),
  Description: text("Description").notNull().default(""),
  /** Null = top-level (main) category. */
  ParentCategoryID: text("ParentCategoryID"),
  SortOrder: integer("SortOrder").notNull().default(0),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/**
 * Future multi-subject assignment (many subjects per book).
 * Today the UI writes a single primary main+sub via Books.MainCategoryID/SubCategoryID;
 * this table mirrors the primary pair so multi-subject can expand without a new schema.
 */
export const bookSubjects = pgTable("BookSubjects", {
  BookSubjectID: text("BookSubjectID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  MainCategoryID: text("MainCategoryID")
    .notNull()
    .references(() => categories.CategoryID),
  SubCategoryID: text("SubCategoryID")
    .notNull()
    .references(() => categories.CategoryID),
  /** First/primary subject for the book; extra rows reserved for later multi-select. */
  IsPrimary: boolean("IsPrimary").notNull().default(true),
  SortOrder: integer("SortOrder").notNull().default(0),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const BOOK_PERSON_ROLES = [
  "author",
  "poet",
  "translator",
  "other",
] as const;
export type BookPersonRole = (typeof BOOK_PERSON_ROLES)[number];

export const bookPeople = pgTable("BookPeople", {
  BookPersonID: text("BookPersonID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  PersonID: text("PersonID")
    .notNull()
    .references(() => people.PersonID),
  Role: text("Role").notNull().default("author"),
  SortOrder: integer("SortOrder").notNull().default(0),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
});

/**
 * Genre = style/kind of work (independent of Book Type and subject categories).
 * Groups organize genres for pickers; a genre belongs to exactly one group.
 */
export const genreGroups = pgTable("GenreGroups", {
  GenreGroupID: text("GenreGroupID").primaryKey(),
  Title: text("Title").notNull(),
  Description: text("Description").notNull().default(""),
  SortOrder: integer("SortOrder").notNull().default(0),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const genres = pgTable("Genres", {
  GenreID: text("GenreID").primaryKey(),
  GenreGroupID: text("GenreGroupID")
    .notNull()
    .references(() => genreGroups.GenreGroupID),
  Title: text("Title").notNull(),
  Description: text("Description").notNull().default(""),
  SortOrder: integer("SortOrder").notNull().default(0),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/** Book ↔ Genre many-to-many (optional; multi-select across groups). */
export const bookGenres = pgTable("BookGenres", {
  BookGenreID: text("BookGenreID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  GenreID: text("GenreID")
    .notNull()
    .references(() => genres.GenreID),
  SortOrder: integer("SortOrder").notNull().default(0),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
});

export type GenreGroup = typeof genreGroups.$inferSelect;
export type Genre = typeof genres.$inferSelect;
export type BookGenre = typeof bookGenres.$inferSelect;

/**
 * Keyword identity is (Term + Meaning), not Term alone.
 * Same surface word with different meanings = separate Keyword rows.
 */
export const keywords = pgTable("Keywords", {
  KeywordID: text("KeywordID").primaryKey(),
  OwnerUserID: text("OwnerUserID")
    .notNull()
    .references(() => users.UserID),
  /** Surface word (کلیدواژه). */
  Term: text("Term").notNull(),
  /** Full meaning / description — part of identity with Term. */
  Meaning: text("Meaning").notNull().default(""),
  /** Stable hash of normalized Term + Meaning for unique identity. */
  IdentityKey: text("IdentityKey").notNull().default(""),
  /** English equivalent. */
  NameEn: text("NameEn").notNull().default(""),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/** Book ↔ Keyword many-to-many. */
export const bookKeywords = pgTable("BookKeywords", {
  BookKeywordID: text("BookKeywordID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  KeywordID: text("KeywordID")
    .notNull()
    .references(() => keywords.KeywordID),
  SortOrder: integer("SortOrder").notNull().default(0),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
});

export const bookLists = pgTable("BookLists", {
  BookListID: text("BookListID").primaryKey(),
  LibraryID: text("LibraryID")
    .notNull()
    .references(() => libraries.LibraryID),
  Name: text("Name").notNull(),
  ListKind: text("ListKind").notNull().default("custom"),
  SortOrder: integer("SortOrder").notNull().default(0),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const bookListItems = pgTable("BookListItems", {
  BookListItemID: text("BookListItemID").primaryKey(),
  BookListID: text("BookListID")
    .notNull()
    .references(() => bookLists.BookListID),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  Note: text("Note").notNull().default(""),
  SortOrder: integer("SortOrder").notNull().default(0),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
});

export const LENDING_STATUSES = [
  "requested",
  "approved",
  "rejected",
  "returned",
  "cancelled",
] as const;
export type LendingStatus = (typeof LENDING_STATUSES)[number];

export const lendingRequests = pgTable("LendingRequests", {
  LendingRequestID: text("LendingRequestID").primaryKey(),
  BookID: text("BookID")
    .notNull()
    .references(() => books.BookID),
  LibraryID: text("LibraryID")
    .notNull()
    .references(() => libraries.LibraryID),
  OwnerUserID: text("OwnerUserID")
    .notNull()
    .references(() => users.UserID),
  BorrowerUserID: text("BorrowerUserID")
    .notNull()
    .references(() => users.UserID),
  Status: text("Status").notNull().default("requested"),
  Message: text("Message").notNull().default(""),
  OwnerNote: text("OwnerNote").notNull().default(""),
  RequestedAt: text("RequestedAt").notNull(),
  DecidedAt: text("DecidedAt"),
  ReturnedAt: text("ReturnedAt"),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Library = typeof libraries.$inferSelect;
export type NewLibrary = typeof libraries.$inferInsert;
export type ShelfScheme = typeof shelfSchemes.$inferSelect;
export type NewShelfScheme = typeof shelfSchemes.$inferInsert;
export type Shelf = typeof shelves.$inferSelect;
export type NewShelf = typeof shelves.$inferInsert;
export type Book = typeof books.$inferSelect;
export type NewBook = typeof books.$inferInsert;
export type ReadingRecord = typeof readingRecords.$inferSelect;
export type NewReadingRecord = typeof readingRecords.$inferInsert;
export type Person = typeof people.$inferSelect;
export type Publisher = typeof publishers.$inferSelect;
export type Bookstore = typeof bookstores.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type BookSubject = typeof bookSubjects.$inferSelect;
export type Keyword = typeof keywords.$inferSelect;
export type BookKeyword = typeof bookKeywords.$inferSelect;
export type BookList = typeof bookLists.$inferSelect;
export type LendingRequest = typeof lendingRequests.$inferSelect;

export const LIBRARY_ACCESS_LEVELS = ["private", "restricted", "public"] as const;
export type LibraryAccessLevel = (typeof LIBRARY_ACCESS_LEVELS)[number];

export const manualLoans = pgTable("ManualLoans", {
  ManualLoanID: text("ManualLoanID").primaryKey(),
  OwnerUserID: text("OwnerUserID").notNull(),
  BookID: text("BookID").notNull(),
  /** out = I lent to a guest; in = I borrowed from a guest. */
  Direction: text("Direction").notNull().default("out"),
  BookTitle: text("BookTitle").notNull().default(""),
  BookAuthor: text("BookAuthor").notNull().default(""),
  PersonName: text("PersonName").notNull(),
  PersonContact: text("PersonContact").notNull().default(""),
  Note: text("Note").notNull().default(""),
  LentAt: text("LentAt").notNull(),
  DueAt: text("DueAt"),
  ReturnedAt: text("ReturnedAt"),
  IsActive: boolean("IsActive").notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});
export type ManualLoan = typeof manualLoans.$inferSelect;

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType() {
    return "bytea";
  },
  toDriver(value) {
    return value;
  },
  fromDriver(value) {
    return Buffer.from(value);
  },
});

/** Uploaded covers and photos live in the database so hosted deployments need no writable disk. */
export const storedImages = pgTable("StoredImages", {
  FileName: text("FileName").primaryKey(),
  MimeType: text("MimeType").notNull(),
  Data: bytea("Data").notNull(),
  /** Uploader; used for per-user cover authorization. Empty for legacy rows. */
  OwnerUserID: text("OwnerUserID").notNull().default(""),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/** Derived WebP thumbnails. Null Data means the original image should be served. */
export const storedImageThumbnails = pgTable("StoredImageThumbnails", {
  FileName: text("FileName")
    .primaryKey()
    .references(() => storedImages.FileName, { onDelete: "cascade" }),
  Data: bytea("Data"),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/**
 * Per-user rating and notes about a shared directory entity
 * (person / publisher / bookstore). Shared rows carry identity only.
 */
export const entityUserData = pgTable("EntityUserData", {
  EntryKey: text("EntryKey").primaryKey(),
  UserID: text("UserID").notNull(),
  EntityKind: text("EntityKind").notNull(),
  EntityID: text("EntityID").notNull(),
  UserRating: doublePrecision("UserRating"),
  Notes: text("Notes").notNull().default(""),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/** Shared fixed-window rate limit counters (work across server instances). */
export const rateLimits = pgTable("RateLimits", {
  LimitKey: text("LimitKey").primaryKey(),
  Count: integer("Count").notNull().default(0),
  ResetAt: doublePrecision("ResetAt").notNull(),
});

export const appMeta = pgTable("AppMeta", {
  Key: text("Key").primaryKey(),
  Value: text("Value").notNull(),
});

export const MYTHIC_TIERS = ["gold", "silver", "bronze"] as const;
export type MythicTier = (typeof MYTHIC_TIERS)[number];

export const CATALOG_ENTITY_KINDS = ["person", "publisher", "book"] as const;
export type CatalogEntityKind = (typeof CATALOG_ENTITY_KINDS)[number];

export const CATALOG_CHANGE_STATUSES = [
  "pending",
  "approved",
  "rejected",
] as const;
export type CatalogChangeStatus = (typeof CATALOG_CHANGE_STATUSES)[number];

/** Pending create/edit proposals for shared catalog entities. */
export const catalogChangeRequests = pgTable("CatalogChangeRequests", {
  ChangeRequestID: text("ChangeRequestID").primaryKey(),
  EntityKind: text("EntityKind").notNull(),
  /** Null for create proposals. */
  EntityID: text("EntityID"),
  Action: text("Action").notNull().default("update"),
  /** JSON payload of proposed fields. */
  PayloadJson: text("PayloadJson").notNull().default("{}"),
  Status: text("Status").notNull().default("pending"),
  SubmittedByUserID: text("SubmittedByUserID")
    .notNull()
    .references(() => users.UserID),
  ReviewedByUserID: text("ReviewedByUserID"),
  ReviewNote: text("ReviewNote").notNull().default(""),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/** How often a country/city code was chosen (for picker sorting). */
export const placeUsageStats = pgTable("PlaceUsageStats", {
  PlaceUsageID: text("PlaceUsageID").primaryKey(),
  PlaceKind: text("PlaceKind").notNull(),
  PlaceKey: text("PlaceKey").notNull(),
  UseCount: integer("UseCount").notNull().default(0),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});
