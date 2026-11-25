import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

/**
 * Auth + libraries + shelf schemes + shelves + catalog + lending.
 * Column names are PascalCase per project convention.
 */
export const users = sqliteTable("Users", {
  UserID: text("UserID").primaryKey(),
  Email: text("Email").notNull().unique(),
  PasswordHash: text("PasswordHash").notNull(),
  DisplayName: text("DisplayName").notNull(),
  IsActive: integer("IsActive", { mode: "boolean" }).notNull().default(true),
  MustChangePassword: integer("MustChangePassword", { mode: "boolean" })
    .notNull()
    .default(true),
  TempPasswordExpiresAt: text("TempPasswordExpiresAt"),
  /** Soft reputation score (starts at 100). */
  ReputationScore: integer("ReputationScore").notNull().default(100),
  Role: text("Role").notNull().default("user"),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/** LibraryAccessLevel: private | restricted | public */
export const libraries = sqliteTable("Libraries", {
  LibraryID: text("LibraryID").primaryKey(),
  OwnerUserID: text("OwnerUserID")
    .notNull()
    .references(() => users.UserID),
  Name: text("Name").notNull(),
  NameModerationStatus: text("NameModerationStatus").notNull().default("ok"),
  AccessLevel: text("AccessLevel").notNull().default("private"),
  IsDefault: integer("IsDefault", { mode: "boolean" }).notNull().default(false),
  IsActive: integer("IsActive", { mode: "boolean" }).notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const SHELF_SCHEME_KINDS = [
  "publication_date",
  "subject_genre",
  "author",
  "book_group_type",
  "color_appearance",
  "custom",
] as const;
export type ShelfSchemeKind = (typeof SHELF_SCHEME_KINDS)[number];

export const shelfSchemes = sqliteTable("ShelfSchemes", {
  ShelfSchemeID: text("ShelfSchemeID").primaryKey(),
  LibraryID: text("LibraryID")
    .notNull()
    .references(() => libraries.LibraryID),
  Name: text("Name").notNull(),
  SchemeKind: text("SchemeKind").notNull().default("custom"),
  IsDefault: integer("IsDefault", { mode: "boolean" }).notNull().default(false),
  GridColumns: integer("GridColumns").notNull().default(1),
  GridRows: integer("GridRows").notNull().default(0),
  IsActive: integer("IsActive", { mode: "boolean" }).notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const shelves = sqliteTable("Shelves", {
  ShelfID: text("ShelfID").primaryKey(),
  ShelfSchemeID: text("ShelfSchemeID")
    .notNull()
    .references(() => shelfSchemes.ShelfSchemeID),
  Name: text("Name").notNull(),
  SortOrder: integer("SortOrder").notNull().default(0),
  IsLocked: integer("IsLocked", { mode: "boolean" }).notNull().default(false),
  IsActive: integer("IsActive", { mode: "boolean" }).notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const BOOK_READING_STATUSES = ["unread", "reading", "read"] as const;
export type BookReadingStatus = (typeof BOOK_READING_STATUSES)[number];

export const BOOK_WORK_KINDS = [
  "novel",
  "poetry",
  "play",
  "screenplay",
  "essay",
  "other",
] as const;
export type BookWorkKind = (typeof BOOK_WORK_KINDS)[number];

/** Lightweight book catalog (Edition/Copy split later). */
export const books = sqliteTable("Books", {
  BookID: text("BookID").primaryKey(),
  LibraryID: text("LibraryID")
    .notNull()
    .references(() => libraries.LibraryID),
  Title: text("Title").notNull(),
  /** Persian display title (mirrors Title when set). */
  TitleFa: text("TitleFa").notNull().default(""),
  TitleEn: text("TitleEn").notNull().default(""),
  /** Original-language title (e.g. Russian). */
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
  IsTranslation: integer("IsTranslation", { mode: "boolean" })
    .notNull()
    .default(false),
  EditionNote: text("EditionNote").notNull().default(""),
  Description: text("Description").notNull().default(""),
  WorkKind: text("WorkKind").notNull().default("other"),
  Characters: text("Characters").notNull().default(""),
  PlotSummary: text("PlotSummary").notNull().default(""),
  ReaderTakeaways: text("ReaderTakeaways").notNull().default(""),
  CoverPath: text("CoverPath"),
  EnrichmentSource: text("EnrichmentSource").notNull().default(""),
  ShelfID: text("ShelfID"),
  ReadingStatus: text("ReadingStatus").notNull().default("unread"),
  /** User star rating 1–5; null = unrated. */
  UserRating: integer("UserRating"),
  /** Reading queue priority; null = not in reading queue. */
  QueuePriority: integer("QueuePriority"),
  /** Purchase queue priority; null = not in purchase queue. */
  PurchaseQueuePriority: integer("PurchaseQueuePriority"),
  /** When set, book left the purchase queue as bought. */
  PurchasedDateTime: text("PurchasedDateTime"),
  IsActive: integer("IsActive", { mode: "boolean" }).notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

/**
 * Per-library shelf placement for a book.
 * A book owned in one library can appear on shelves of other libraries the owner controls.
 */
export const bookPlacements = sqliteTable("BookPlacements", {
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
  "other",
] as const;
export type PersonKind = (typeof PERSON_KINDS)[number];

/** Personal directory of people (authors, poets, translators…). */
export const people = sqliteTable("People", {
  PersonID: text("PersonID").primaryKey(),
  OwnerUserID: text("OwnerUserID")
    .notNull()
    .references(() => users.UserID),
  Name: text("Name").notNull(),
  /** Persian writing (mirrors Name when set). */
  NameFa: text("NameFa").notNull().default(""),
  NameEn: text("NameEn").notNull().default(""),
  /** Original-script name. */
  NameOriginal: text("NameOriginal").notNull().default(""),
  PersonKind: text("PersonKind").notNull().default("author"),
  Notes: text("Notes").notNull().default(""),
  PhotoPath: text("PhotoPath"),
  IsActive: integer("IsActive", { mode: "boolean" }).notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const publishers = sqliteTable("Publishers", {
  PublisherID: text("PublisherID").primaryKey(),
  OwnerUserID: text("OwnerUserID")
    .notNull()
    .references(() => users.UserID),
  Name: text("Name").notNull(),
  Notes: text("Notes").notNull().default(""),
  PhotoPath: text("PhotoPath"),
  IsActive: integer("IsActive", { mode: "boolean" }).notNull().default(true),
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

export const bookPeople = sqliteTable("BookPeople", {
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

export const bookLists = sqliteTable("BookLists", {
  BookListID: text("BookListID").primaryKey(),
  LibraryID: text("LibraryID")
    .notNull()
    .references(() => libraries.LibraryID),
  Name: text("Name").notNull(),
  ListKind: text("ListKind").notNull().default("custom"),
  IsActive: integer("IsActive", { mode: "boolean" }).notNull().default(true),
  CreatedBy: text("CreatedBy").notNull(),
  CreatedDateTime: text("CreatedDateTime").notNull(),
  ModifiedBy: text("ModifiedBy").notNull(),
  ModifiedDateTime: text("ModifiedDateTime").notNull(),
});

export const bookListItems = sqliteTable("BookListItems", {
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

export const lendingRequests = sqliteTable("LendingRequests", {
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
export type Person = typeof people.$inferSelect;
export type Publisher = typeof publishers.$inferSelect;
export type BookList = typeof bookLists.$inferSelect;
export type LendingRequest = typeof lendingRequests.$inferSelect;

export const LIBRARY_ACCESS_LEVELS = ["private", "restricted", "public"] as const;
export type LibraryAccessLevel = (typeof LIBRARY_ACCESS_LEVELS)[number];
