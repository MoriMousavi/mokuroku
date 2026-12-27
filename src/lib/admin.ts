import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

export function isAdminRole(role: string | null | undefined): boolean {
  return (role ?? "").toLowerCase() === "admin";
}

export async function getUserRole(userID: string): Promise<string> {
  const row = await db
    .select({ Role: users.Role })
    .from(users)
    .where(eq(users.UserID, userID))
    .limit(1)
    .then((rows) => rows[0]);
  return row?.Role ?? "user";
}

export async function isAdminUser(userID: string): Promise<boolean> {
  return isAdminRole(await getUserRole(userID));
}

/**
 * The hosted bootstrap account (CreatedBy = bootstrap) is the only account
 * this function may grant admin. It never promotes some other user.
 */
export async function ensureAdminBootstrap(): Promise<void> {
  const pending = await db
    .select({ UserID: users.UserID })
    .from(users)
    .where(
      sql`${users.CreatedBy} = 'bootstrap' and ${users.IsActive} = true and lower(${users.Role}) <> 'admin'`,
    )
    .limit(1);
  if (pending.length === 0) return;
  await db
    .update(users)
    .set({
      Role: "admin",
      ModifiedBy: "system",
      ModifiedDateTime: new Date().toISOString(),
    })
    .where(
      sql`${users.CreatedBy} = 'bootstrap' and ${users.IsActive} = true and lower(${users.Role}) <> 'admin'`,
    );
}
