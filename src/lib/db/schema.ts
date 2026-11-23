import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

/**
 * Slice login + library home.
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

export const libraries = sqliteTable("Libraries", {
  LibraryID: text("LibraryID").primaryKey(),
  OwnerUserID: text("OwnerUserID")
    .notNull()
    .references(() => users.UserID),
  Name: text("Name").notNull(),
  AccessLevel: text("AccessLevel").notNull().default("private"),
  IsDefault: integer("IsDefault", { mode: "boolean" }).notNull().default(false),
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
