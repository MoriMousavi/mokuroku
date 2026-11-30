import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIpFromRequest } from "@/lib/client-ip";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { deliverTempPassword } from "@/lib/mail";
import {
  generateTempPassword,
  isDevRevealEnabled,
  isHostedDatabase,
  isInviteEnabled,
  isResetRevealEnabled,
  isTempPasswordDeliveryAvailable,
  tempPasswordExpiresAt,
} from "@/lib/password";
import { takeToken } from "@/lib/rate-limit";

const bodySchema = z.object({
  email: z.string().email().max(320),
  reset: z.boolean().optional(),
});

function genericTempIssued(expiresAt: string) {
  return NextResponse.json({
    ok: true,
    status: "temp_issued" as const,
    expiresAt,
    channel: "console" as const,
  });
}

export async function POST(request: Request) {
  // Fail closed: production / hosted / disabled never rotate passwords.
  if (
    isHostedDatabase() ||
    process.env.NODE_ENV === "production" ||
    !isInviteEnabled() ||
    !isTempPasswordDeliveryAvailable()
  ) {
    return NextResponse.json({ error: "invite_disabled" }, { status: 403 });
  }

  const ip = clientIpFromRequest(request);
  const ipLimit = await takeToken(`invite-ip:${ip}`, 5, 15 * 60 * 1000);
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
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const emailLimit = await takeToken(`invite-email:${email}`, 2, 15 * 60 * 1000);
  if (!emailLimit.ok) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSec: emailLimit.retryAfterSec },
      { status: 429 },
    );
  }

  const existing = await db
    .select()
    .from(users)
    .where(eq(users.Email, email))
    .limit(1)
    .then((rows) => rows[0]);

  const isReset = parsed.data.reset === true;
  const placeholderExpires = tempPasswordExpiresAt(24);

  // Anti-enumeration: unknown reset looks like a successful issue.
  if (isReset && !existing) {
    return genericTempIssued(placeholderExpires);
  }

  if (existing && !existing.MustChangePassword && !isReset) {
    return NextResponse.json({
      ok: true,
      status: "has_password" as const,
    });
  }

  // Delivery must be available before any password hash change (no lockouts).
  if (!isTempPasswordDeliveryAvailable()) {
    return NextResponse.json({ error: "invite_disabled" }, { status: 403 });
  }

  const tempPassword = generateTempPassword(12);
  const expiresAt = tempPasswordExpiresAt(24);
  const now = new Date().toISOString();
  const passwordHash = await hash(tempPassword, 12);

  if (existing) {
    await db
      .update(users)
      .set({
        PasswordHash: passwordHash,
        MustChangePassword: true,
        TempPasswordExpiresAt: expiresAt,
        ModifiedBy: "invite",
        ModifiedDateTime: now,
        IsActive: true,
      })
      .where(eq(users.UserID, existing.UserID));
  } else {
    const localPart = email.split("@")[0] ?? "user";
    await db.insert(users).values({
      UserID: randomUUID(),
      Email: email,
      PasswordHash: passwordHash,
      DisplayName: localPart,
      IsActive: true,
      MustChangePassword: true,
      TempPasswordExpiresAt: expiresAt,
      CreatedBy: "invite",
      CreatedDateTime: now,
      ModifiedBy: "invite",
      ModifiedDateTime: now,
    });
  }

  await deliverTempPassword({ email, tempPassword, expiresAt });

  const payload: {
    ok: true;
    status: "temp_issued";
    expiresAt: string;
    channel: "console";
    devTempPassword?: string;
  } = {
    ok: true,
    status: "temp_issued",
    expiresAt,
    channel: "console",
  };

  const mayReveal =
    isTempPasswordDeliveryAvailable() &&
    (isReset ? isResetRevealEnabled() : isDevRevealEnabled());
  if (mayReveal) {
    payload.devTempPassword = tempPassword;
  }

  return NextResponse.json(payload);
}
