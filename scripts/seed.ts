import { randomUUID } from "node:crypto";
import { hashSync } from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { db, sqlitePath } from "../src/lib/db";
import { users } from "../src/lib/db/schema";

const DEMO_EMAIL = "demo@soroush.local";
const DEMO_PASSWORD = "Demo1234!";
const DEMO_NAME = "کاربر نمونه";

function ensureSchema() {
  db.run(sql`
    CREATE TABLE IF NOT EXISTS Users (
      UserID TEXT PRIMARY KEY NOT NULL,
      Email TEXT NOT NULL UNIQUE,
      PasswordHash TEXT NOT NULL,
      DisplayName TEXT NOT NULL,
      IsActive INTEGER NOT NULL DEFAULT 1,
      CreatedBy TEXT NOT NULL,
      CreatedDateTime TEXT NOT NULL,
      ModifiedBy TEXT NOT NULL,
      ModifiedDateTime TEXT NOT NULL
    )
  `);
}

async function main() {
  ensureSchema();

  const now = new Date().toISOString();
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.Email, DEMO_EMAIL))
    .limit(1)
    .then((rows) => rows[0]);

  if (existing) {
    console.log(`Demo user already exists: ${DEMO_EMAIL}`);
    console.log(`SQLite: ${sqlitePath}`);
    return;
  }

  const userId = randomUUID();
  await db.insert(users).values({
    UserID: userId,
    Email: DEMO_EMAIL,
    PasswordHash: hashSync(DEMO_PASSWORD, 12),
    DisplayName: DEMO_NAME,
    IsActive: true,
    CreatedBy: "seed",
    CreatedDateTime: now,
    ModifiedBy: "seed",
    ModifiedDateTime: now,
  });

  console.log("Seeded demo user");
  console.log(`  Email:    ${DEMO_EMAIL}`);
  console.log(`  Password: ${DEMO_PASSWORD}`);
  console.log(`  SQLite:   ${sqlitePath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
