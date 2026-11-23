import { hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { ensureDefaultLibrary } from "@/lib/libraries";

const bodySchema = z
  .object({
    password: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: "mismatch",
    path: ["confirmPassword"],
  });

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_password" }, { status: 400 });
  }

  const row = await db
    .select()
    .from(users)
    .where(eq(users.UserID, session.user.id))
    .limit(1)
    .then((rows) => rows[0]);

  if (!row || !row.IsActive) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!row.MustChangePassword) {
    return NextResponse.json({ ok: true, status: "already_set" as const });
  }

  const now = new Date().toISOString();
  const passwordHash = await hash(parsed.data.password, 12);

  await db
    .update(users)
    .set({
      PasswordHash: passwordHash,
      MustChangePassword: false,
      TempPasswordExpiresAt: null,
      ModifiedBy: session.user.id,
      ModifiedDateTime: now,
    })
    .where(eq(users.UserID, session.user.id));

  await ensureDefaultLibrary(session.user.id);

  return NextResponse.json({ ok: true, status: "updated" as const });
}
