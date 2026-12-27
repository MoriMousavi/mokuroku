import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

/** One user lookup shared by authentication, theme, and profile in a server render. */
export const getRequestUser = cache(async (userID: string) => {
  const row = await db
    .select({
      IsActive: users.IsActive,
      ThemeKey: users.ThemeKey,
      DisplayName: users.DisplayName,
      Email: users.Email,
    })
    .from(users)
    .where(eq(users.UserID, userID))
    .limit(1)
    .then((rows) => rows[0]);
  return row ?? null;
});