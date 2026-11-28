import { randomBytes } from "node:crypto";

/** Cryptographically strong temporary password (no ambiguous chars). */
export function generateTempPassword(length = 12): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

export function tempPasswordExpiresAt(hours = 24): string {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

function isHostedDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Forgot-password reveal on screen is local-only (no DATABASE_URL).
 * Hosted always delivers via SMTP — never echo the temp password in the API.
 */
export function isResetRevealEnabled(): boolean {
  if (isHostedDatabase() || process.env.NODE_ENV === "production") return false;
  if (process.env.AUTH_RESET_REVEAL === "true") return true;
  if (process.env.AUTH_RESET_REVEAL === "false") return false;
  return isInviteEnabled() && !process.env.SMTP_HOST;
}

/**
 * Self-service invite / reset:
 * - Local (no DATABASE_URL): on by default for personal/LAN use.
 * - Hosted Postgres: off unless AUTH_INVITE_ENABLED=true AND SMTP_HOST is set
 *   (proof-of-email delivery). Console reveal is never used on hosted.
 */
export function isInviteEnabled(): boolean {
  if (process.env.AUTH_INVITE_ENABLED === "false") return false;
  if (isHostedDatabase()) {
    return (
      process.env.AUTH_INVITE_ENABLED === "true" &&
      Boolean(process.env.SMTP_HOST?.trim())
    );
  }
  if (process.env.AUTH_INVITE_ENABLED === "true") return true;
  return true;
}

export function isDevRevealEnabled(): boolean {
  if (isHostedDatabase() || process.env.NODE_ENV === "production") return false;
  if (process.env.AUTH_DEV_REVEAL_TEMP === "true") return true;
  if (process.env.AUTH_DEV_REVEAL_TEMP === "false") return false;
  return true;
}
