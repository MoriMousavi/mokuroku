import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

/**
 * Slice 1 (+ polish): Users with invite / must-change-password support.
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

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
