import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIpFromRequest } from "@/lib/client-ip";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { ensureDefaultLibrary } from "@/lib/libraries";
import { isRegistrationEnabled } from "@/lib/password";
import { takeToken } from "@/lib/rate-limit";

const bodySchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(8).max(128),
  displayName: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  // Hosted / production: bootstrap accounts only — no public self-signup.
  if (!isRegistrationEnabled()) {
    return NextResponse.json({ error: "register_disabled" }, { status: 403 });
  }

  const ip = clientIpFromRequest(request);
  const ipLimit = await takeToken(`register-ip:${ip}`, 3, 15 * 60 * 1000);
  if (!ipLimit.ok) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSec: ipLimit.retryAfterSec },
      { status: 429 },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const password = parsed.data.password;
  const displayName =
    parsed.data.displayName?.trim() || email.split("@")[0] || "user";

  const emailLimit = await takeToken(`register-email:${email}`, 2, 60 * 60 * 1000);
  if (!emailLimit.ok) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSec: emailLimit.retryAfterSec },
      { status: 429 },
    );
  }

  const existing = await db
    .select({ UserID: users.UserID })
    .from(users)
    .where(sql`lower(${users.Email}) = ${email}`)
    .limit(1)
    .then((rows) => rows[0]);
  if (existing) {
    return NextResponse.json({ error: "exists" }, { status: 409 });
  }

  const now = new Date().toISOString();
  const userID = randomUUID();
  await db.insert(users).values({
    UserID: userID,
    Email: email,
    PasswordHash: await hash(password, 12),
    DisplayName: displayName,
    IsActive: true,
    MustChangePassword: false,
    TempPasswordExpiresAt: null,
    CreatedBy: "register",
    CreatedDateTime: now,
    ModifiedBy: "register",
    ModifiedDateTime: now,
  });

  await ensureDefaultLibrary(userID);

  return NextResponse.json({ ok: true, email });
}
