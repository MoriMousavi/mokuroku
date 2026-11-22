import { randomUUID } from "node:crypto";
import { hashSync } from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { db, sqlitePath } from "../src/lib/db";
import { users } from "../src/lib/db/schema";
import { generateTempPassword, tempPasswordExpiresAt } from "../src/lib/password";

const DEMO_EMAIL = "demo@soroush.local";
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

  // Older slice DBs may lack these columns — ignore if already present.
  try {
    db.run(sql`ALTER TABLE Users ADD COLUMN MustChangePassword INTEGER NOT NULL DEFAULT 1`);
  } catch {
    /* column exists */
  }
  try {
    db.run(sql`ALTER TABLE Users ADD COLUMN TempPasswordExpiresAt TEXT`);
  } catch {
    /* column exists */
  }
}

async function main() {
  ensureSchema();

  const now = new Date().toISOString();
  const tempPassword = generateTempPassword(12);
  const expiresAt = tempPasswordExpiresAt(24);
  const passwordHash = hashSync(tempPassword, 12);

  const existing = await db
    .select()
    .from(users)
    .where(eq(users.Email, DEMO_EMAIL))
    .limit(1)
    .then((rows) => rows[0]);

  if (existing) {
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
      .where(eq(users.UserID, existing.UserID));
  } else {
    await db.insert(users).values({
      UserID: randomUUID(),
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
  }

  console.log("");
  console.log("========== SOROUSH DEMO SEED ==========");
  console.log(`Email:         ${DEMO_EMAIL}`);
  console.log(`Temp password: ${tempPassword}`);
  console.log(`Expires (UTC): ${expiresAt}`);
  console.log("Must change password on first login: YES");
  console.log(`SQLite:        ${sqlitePath}`);
  console.log("=======================================");
  console.log("");
  console.log("Or click «دریافت رمز موقت» on /login (prints to server console).");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
