import { asc, eq, sql } from "drizzle-orm";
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
 * Bootstrap account is always admin. Also promotes the oldest active user
 * when no admin exists yet (first-deploy safety).
 */
export async function ensureAdminBootstrap(): Promise<void> {
  const admins = await db
    .select({ UserID: users.UserID })
    .from(users)
    .where(sql`lower(${users.Role}) = 'admin' and ${users.IsActive} = true`)
    .limit(1);
  if (admins.length > 0) {
    // Keep bootstrap users as admin.
    await db
      .update(users)
      .set({ Role: "admin" })
      .where(sql`${users.CreatedBy} = 'bootstrap' and lower(${users.Role}) <> 'admin'`);
    return;
  }

  const bootstrap = await db
    .select({ UserID: users.UserID })
    .from(users)
    .where(sql`${users.CreatedBy} = 'bootstrap' and ${users.IsActive} = true`)
    .limit(1)
    .then((rows) => rows[0]);
  if (bootstrap) {
    await db
      .update(users)
      .set({
        Role: "admin",
        ModifiedBy: "system",
        ModifiedDateTime: new Date().toISOString(),
      })
      .where(eq(users.UserID, bootstrap.UserID));
    return;
  }

  const first = await db
    .select({ UserID: users.UserID })
    .from(users)
    .where(eq(users.IsActive, true))
    .orderBy(asc(users.CreatedDateTime))
    .limit(1)
    .then((rows) => rows[0]);
  if (first) {
    await db
      .update(users)
      .set({
        Role: "admin",
        ModifiedBy: "system",
        ModifiedDateTime: new Date().toISOString(),
      })
      .where(eq(users.UserID, first.UserID));
  }
}
