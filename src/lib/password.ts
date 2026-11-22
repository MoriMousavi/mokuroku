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

export function isDevRevealEnabled(): boolean {
  if (process.env.AUTH_DEV_REVEAL_TEMP === "true") return true;
  if (process.env.AUTH_DEV_REVEAL_TEMP === "false") return false;
  return process.env.NODE_ENV !== "production";
}
