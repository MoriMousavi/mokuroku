import { hashSync } from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { brand } from "../src/lib/brand";
import { db, sqlitePath } from "../src/lib/db";
import { users } from "../src/lib/db/schema";
import { ensureDefaultLibrary } from "../src/lib/libraries";
import { generateTempPassword, tempPasswordExpiresAt } from "../src/lib/password";

const DEMO_EMAIL = "demo@mokuroku.local";
const DEMO_NAME = "کاربر نمونه";

function ensureSchema() {
  db.run(sql`
    CREATE TABLE IF NOT EXISTS Users (
      UserID TEXT PRIMARY KEY NOT NULL,
      Email TEXT NOT NULL UNIQUE,
      PasswordHash TEXT NOT NULL,
      DisplayName TEXT NOT NULL,
      IsActive INTEGER NOT NULL DEFAULT 1,
      MustChangePassword INTEGER NOT NULL DEFAULT 1,
      TempPasswordExpiresAt TEXT,
      CreatedBy TEXT NOT NULL,
      CreatedDateTime TEXT NOT NULL,
      ModifiedBy TEXT NOT NULL,
      ModifiedDateTime TEXT NOT NULL
    )
  `);
  db.run(sql`
    CREATE TABLE IF NOT EXISTS Libraries (
      LibraryID TEXT PRIMARY KEY NOT NULL,
      OwnerUserID TEXT NOT NULL,
      Name TEXT NOT NULL,
      NameModerationStatus TEXT NOT NULL DEFAULT 'ok',
      AccessLevel TEXT NOT NULL DEFAULT 'private',
      IsDefault INTEGER NOT NULL DEFAULT 0,
      IsActive INTEGER NOT NULL DEFAULT 1,
      CreatedBy TEXT NOT NULL,
      CreatedDateTime TEXT NOT NULL,
      ModifiedBy TEXT NOT NULL,
      ModifiedDateTime TEXT NOT NULL
    )
  `);
  db.run(sql`
    CREATE TABLE IF NOT EXISTS Shelves (
      ShelfID TEXT PRIMARY KEY NOT NULL,
      LibraryID TEXT NOT NULL,
      Name TEXT NOT NULL,
      AccessLevel TEXT NOT NULL DEFAULT 'inherit_library',
      SortOrder INTEGER NOT NULL DEFAULT 0,
      IsDefault INTEGER NOT NULL DEFAULT 0,
      IsActive INTEGER NOT NULL DEFAULT 1,
      CreatedBy TEXT NOT NULL,
      CreatedDateTime TEXT NOT NULL,
      ModifiedBy TEXT NOT NULL,
      ModifiedDateTime TEXT NOT NULL
    )
  `);

  try {
    db.run(sql`ALTER TABLE Users ADD COLUMN MustChangePassword INTEGER NOT NULL DEFAULT 1`);
  } catch {
    /* exists */
  }
  try {
    db.run(sql`ALTER TABLE Users ADD COLUMN TempPasswordExpiresAt TEXT`);
  } catch {
    /* exists */
  }
  try {
    db.run(
      sql`ALTER TABLE Libraries ADD COLUMN NameModerationStatus TEXT NOT NULL DEFAULT 'ok'`,
    );
  } catch {
    /* exists */
  }
}

async function main() {
  ensureSchema();

  const now = new Date().toISOString();
  const tempPassword = generateTempPassword(12);
  const expiresAt = tempPasswordExpiresAt(24);
  const passwordHash = hashSync(tempPassword, 12);

  let user = await db
    .select()
    .from(users)
    .where(eq(users.Email, DEMO_EMAIL))
    .limit(1)
    .then((rows) => rows[0]);

  if (!user) {
    const legacy = await db
      .select()
      .from(users)
      .where(eq(users.Email, "demo@soroush.local"))
      .limit(1)
      .then((rows) => rows[0]);
    if (legacy) {
      await db
        .update(users)
        .set({
          Email: DEMO_EMAIL,
          PasswordHash: passwordHash,
          DisplayName: DEMO_NAME,
          IsActive: true,
          MustChangePassword: true,
          TempPasswordExpiresAt: expiresAt,
          ModifiedBy: "seed",
          ModifiedDateTime: now,
        })
        .where(eq(users.UserID, legacy.UserID));
      user = { ...legacy, Email: DEMO_EMAIL };
    }
  }

  if (user) {
    await db
      .update(users)
      .set({
        PasswordHash: passwordHash,
        DisplayName: DEMO_NAME,
        IsActive: true,
        MustChangePassword: true,
        TempPasswordExpiresAt: expiresAt,
        ModifiedBy: "seed",
        ModifiedDateTime: now,
      })
      .where(eq(users.UserID, user.UserID));
  } else {
    const userId = randomUUID();
    await db.insert(users).values({
      UserID: userId,
      Email: DEMO_EMAIL,
      PasswordHash: passwordHash,
      DisplayName: DEMO_NAME,
      IsActive: true,
      MustChangePassword: true,
      TempPasswordExpiresAt: expiresAt,
      CreatedBy: "seed",
      CreatedDateTime: now,
      ModifiedBy: "seed",
      ModifiedDateTime: now,
    });
    user = await db
      .select()
      .from(users)
      .where(eq(users.UserID, userId))
      .limit(1)
      .then((rows) => rows[0]!);
  }

  const defaultLib = await ensureDefaultLibrary(user.UserID);

  console.log("");
  console.log("========== MOKUROKU DEMO SEED ==========");
  console.log(`Brand:         ${brand.APP_NAME_EN} / ${brand.APP_NAME}`);
  console.log(`Email:         ${DEMO_EMAIL}`);
  console.log(`Temp password: ${tempPassword}`);
  console.log(`Expires (UTC): ${expiresAt}`);
  console.log(`Default lib:   ${defaultLib.Name}`);
  console.log(`SQLite:        ${sqlitePath}`);
  console.log("========================================");
  console.log("");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
