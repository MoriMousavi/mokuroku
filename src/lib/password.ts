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

export function isHostedDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

/**
 * Forgot-password reveal on screen is local-only (no DATABASE_URL).
 * Hosted never echoes temporary passwords in the API.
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
 * - Hosted Postgres: always off. Bootstrap comes from BOOTSTRAP_* secrets;
 *   there is no real SMTP delivery, so unauthenticated reset must not run.
 */
export function isInviteEnabled(): boolean {
  if (isHostedDatabase()) return false;
  if (process.env.AUTH_INVITE_ENABLED === "false") return false;
  if (process.env.AUTH_INVITE_ENABLED === "true") return true;
  return true;
}

export function isDevRevealEnabled(): boolean {
  if (isHostedDatabase() || process.env.NODE_ENV === "production") return false;
  if (process.env.AUTH_DEV_REVEAL_TEMP === "true") return true;
  if (process.env.AUTH_DEV_REVEAL_TEMP === "false") return false;
  return true;
}
