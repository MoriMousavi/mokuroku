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

/**
 * Forgot-password flow: without SMTP the temp password is shown on screen
 * (personal / LAN use). Set AUTH_RESET_REVEAL=false to disable.
 */
export function isResetRevealEnabled(): boolean {
  if (process.env.AUTH_RESET_REVEAL === "true") return true;
  if (process.env.AUTH_RESET_REVEAL === "false") return false;
  return isInviteEnabled() && !process.env.SMTP_HOST;
}

/**
 * Self-service invite / reset needs a trusted delivery channel (the console stub is
 * not one). On a hosted database it stays off unless AUTH_INVITE_ENABLED=true, so
 * strangers cannot reset or create accounts.
 */
export function isInviteEnabled(): boolean {
  if (process.env.AUTH_INVITE_ENABLED === "true") return true;
  if (process.env.AUTH_INVITE_ENABLED === "false") return false;
  return !process.env.DATABASE_URL;
}

export function isDevRevealEnabled(): boolean {
  if (process.env.AUTH_DEV_REVEAL_TEMP === "true") return true;
  if (process.env.AUTH_DEV_REVEAL_TEMP === "false") return false;
  return process.env.NODE_ENV !== "production";
}
