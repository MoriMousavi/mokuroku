import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

export type Profile = {
  UserID: string;
  Email: string;
  FullName: string;
  DisplayName: string;
  MobileNumber: string;
};

export async function getProfile(userID: string): Promise<Profile | null> {
  const row = await db
    .select({
      UserID: users.UserID,
      Email: users.Email,
      FullName: users.FullName,
      DisplayName: users.DisplayName,
      MobileNumber: users.MobileNumber,
    })
    .from(users)
    .where(eq(users.UserID, userID))
    .limit(1)
    .then((rows) => rows[0]);
  if (!row) return null;
  return { ...row, DisplayName: row.DisplayName.trim() || row.Email };
}

export async function updateProfile(
  userID: string,
  input: { FullName: string; DisplayName: string; MobileNumber: string },
): Promise<Profile | null> {
  const current = await getProfile(userID);
  if (!current) return null;
  await db
    .update(users)
    .set({
      FullName: input.FullName.trim(),
      DisplayName: input.DisplayName.trim() || current.Email,
      MobileNumber: input.MobileNumber.trim(),
      ModifiedBy: userID,
      ModifiedDateTime: new Date().toISOString(),
    })
    .where(eq(users.UserID, userID));
  return getProfile(userID);
}
