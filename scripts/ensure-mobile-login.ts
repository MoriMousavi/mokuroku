/**
 * Local demo only: make sure the demo account exists and can sign in without a
 * temp-password step. Set MOBILE_PASSWORD to (re)set its password; without it the
 * stored password is left untouched. Never used on the hosted deployment.
 */
import { hashSync } from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "../src/lib/db";
import { users } from "../src/lib/db/schema";

const DEMO_EMAIL = "demo@mokuroku.local";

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

  const password = process.env.MOBILE_PASSWORD;
  await db
    .update(users)
    .set({
      ...(password ? { PasswordHash: hashSync(password, 12) } : {}),
      MustChangePassword: false,
      TempPasswordExpiresAt: null,
      IsActive: true,
      ModifiedBy: "mobile-setup",
      ModifiedDateTime: now,
    })
    .where(eq(users.UserID, row.UserID));

  console.log(`Mobile login ready: ${DEMO_EMAIL}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
