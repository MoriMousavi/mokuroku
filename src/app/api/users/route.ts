import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const rows = await db
      .select({
        DisplayName: users.DisplayName,
        Email: users.Email,
        ReputationScore: users.ReputationScore,
        Role: users.Role,
        UserID: users.UserID,
      })
      .from(users)
      .where(eq(users.IsActive, true))
      .orderBy(asc(users.DisplayName));

    return NextResponse.json({
      ok: true,
      users: rows.map((row) => ({
        UserID: row.UserID,
        DisplayName: row.DisplayName,
        Email: row.Email,
        ReputationScore: row.ReputationScore,
        Role: row.Role,
      })),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}