import { NextResponse } from "next/server";
import { compare, hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

const schema = z.object({
  CurrentPassword: z.string().min(1).max(128),
  NewPassword: z.string().min(8).max(128),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const row = await db
    .select({ PasswordHash: users.PasswordHash, IsActive: users.IsActive })
    .from(users)
    .where(eq(users.UserID, session.user.id))
    .limit(1)
    .then((rows) => rows[0]);
  if (!row || !row.IsActive) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!(await compare(parsed.data.CurrentPassword, row.PasswordHash))) {
    return NextResponse.json({ error: "wrong_password" }, { status: 400 });
  }
  if (parsed.data.CurrentPassword === parsed.data.NewPassword) {
    return NextResponse.json({ error: "same_password" }, { status: 400 });
  }
  await db
    .update(users)
    .set({
      PasswordHash: await hash(parsed.data.NewPassword, 12),
      ModifiedBy: session.user.id,
      ModifiedDateTime: new Date().toISOString(),
    })
    .where(eq(users.UserID, session.user.id));
  return NextResponse.json({ ok: true });
}
