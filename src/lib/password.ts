import { randomBytes } from "node:crypto";
import { isHostedDatabase } from "@/lib/db-url";

export { isHostedDatabase } from "@/lib/db-url";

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

/** True when temp-password delivery can actually reach the user (local console only). */
export function isTempPasswordDeliveryAvailable(): boolean {
  if (isHostedDatabase() || process.env.NODE_ENV === "production") return false;
  return true;
}

/**
 * Self-service signup:
 * - Hosted Postgres / production: always off (BOOTSTRAP_* only).
 * - Local embedded DB: on by default; set AUTH_REGISTER_ENABLED=false to hide.
 */
export function isRegistrationEnabled(): boolean {
  if (isHostedDatabase() || process.env.NODE_ENV === "production") return false;
  if (process.env.AUTH_REGISTER_ENABLED === "false") return false;
  if (process.env.AUTH_REGISTER_ENABLED === "true") return true;
  return true;
}

/**
 * Forgot-password reveal on screen is local-only (no remote Postgres).
 * Hosted never echoes temporary passwords in the API.
 */
export function isResetRevealEnabled(): boolean {
  if (!isTempPasswordDeliveryAvailable()) return false;
  if (process.env.AUTH_RESET_REVEAL === "true") return true;
  if (process.env.AUTH_RESET_REVEAL === "false") return false;
  return isInviteEnabled() && !process.env.SMTP_HOST;
}

/**
 * Self-service invite / reset:
 * - Hosted Postgres or production: always off (no trusted delivery channel).
 * - Local embedded DB: on by default for personal/LAN use.
 */
export function isInviteEnabled(): boolean {
  if (isHostedDatabase() || process.env.NODE_ENV === "production") return false;
  if (process.env.AUTH_INVITE_ENABLED === "false") return false;
  if (process.env.AUTH_INVITE_ENABLED === "true") return true;
  return true;
}

export function isDevRevealEnabled(): boolean {
  if (!isTempPasswordDeliveryAvailable()) return false;
  if (process.env.AUTH_DEV_REVEAL_TEMP === "true") return true;
  if (process.env.AUTH_DEV_REVEAL_TEMP === "false") return false;
  return true;
}
