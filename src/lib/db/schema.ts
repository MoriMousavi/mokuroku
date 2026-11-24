import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

/**
 * Auth + libraries + shelf schemes + shelves.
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
  /** Shelf board columns (1–6). */
  GridColumns: integer("GridColumns").notNull().default(1),
  /** Preferred row tracks; 0 = auto flow. */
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

/** Lightweight book catalog (Edition/Copy split later). */
export const books = sqliteTable("Books", {
  BookID: text("BookID").primaryKey(),
  LibraryID: text("LibraryID")
    .notNull()
    .references(() => libraries.LibraryID),
  Title: text("Title").notNull(),
  Author: text("Author").notNull().default(""),
  Publisher: text("Publisher").notNull().default(""),
  Translator: text("Translator").notNull().default(""),
  ISBN: text("ISBN").notNull().default(""),
  PublishYear: text("PublishYear").notNull().default(""),
  Language: text("Language").notNull().default("fa"),
  EditionNote: text("EditionNote").notNull().default(""),
  Description: text("Description").notNull().default(""),
  CoverPath: text("CoverPath"),
  EnrichmentSource: text("EnrichmentSource").notNull().default(""),
  ShelfID: text("ShelfID"),
  ReadingStatus: text("ReadingStatus").notNull().default("unread"),
  /** Null = not in reading queue; lower number = higher priority. */
  QueuePriority: integer("QueuePriority"),
  IsActive: integer("IsActive", { mode: "boolean" }).notNull().default(true),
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

export const LIBRARY_ACCESS_LEVELS = ["private", "restricted", "public"] as const;
export type LibraryAccessLevel = (typeof LIBRARY_ACCESS_LEVELS)[number];
