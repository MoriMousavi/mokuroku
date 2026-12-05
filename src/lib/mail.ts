import { isTempPasswordDeliveryAvailable } from "@/lib/password";

/**
 * Delivery stub for invite / temp passwords.
 * Local & free path: log clearly to the server console (no paid SMS/OTP).
 * Hosted / production: refused — no real SMTP transporter is wired, so
 * callers must not change passwords relying on this channel.
 */
export async function deliverTempPassword(params: {
  email: string;
  tempPassword: string;
  expiresAt: string;
}): Promise<{ channel: "console" }> {
  if (!isTempPasswordDeliveryAvailable()) {
    throw new Error("email_delivery_unavailable");
  }

  const banner = [
    "",
    "========== MOKUROKU · رمز موقت / TEMP PASSWORD ==========",
    `Email:          ${params.email}`,
    `Temp password:  ${params.tempPassword}`,
    `Expires (UTC):  ${params.expiresAt}`,
    "Use this once, then set your own password on /set-password.",
    "========================================================",
    "",
  ].join("\n");

  console.log(banner);
  return { channel: "console" };
}
