/**
 * Ensure the demo account can sign in from a phone without a temp-password flow.
 * Idempotent. Does not touch other users.
 */
import { hashSync } from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "../src/lib/db";
import { users } from "../src/lib/db/schema";

const DEMO_EMAIL = "demo@mokuroku.local";
/** Stable local/mobile password — change after first real use if desired. */
const MOBILE_PASSWORD = "MokurokuMobile1!";

async function main() {
  const now = new Date().toISOString();
  const row = await db
    .select()
    .from(users)
    .where(eq(users.Email, DEMO_EMAIL))
    .limit(1)
    .then((rows) => rows[0]);

  if (!row) {
    console.error(`Missing user ${DEMO_EMAIL}. Run: pnpm db:seed`);
    process.exit(1);
  }

  await db
    .update(users)
    .set({
      PasswordHash: hashSync(MOBILE_PASSWORD, 12),
      MustChangePassword: false,
      TempPasswordExpiresAt: null,
      IsActive: true,
      ModifiedBy: "mobile-setup",
      ModifiedDateTime: now,
    })
    .where(eq(users.UserID, row.UserID));

  console.log("Mobile login ready:");
  console.log(`  email:    ${DEMO_EMAIL}`);
  console.log(`  password: ${MOBILE_PASSWORD}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
