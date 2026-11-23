/**
 * Delivery stub for invite / temp passwords.
 * Local & free path: log clearly to the server console (no paid SMS/OTP).
 * Later: plug in free email (Resend free tier, Nodemailer + SMTP, magic link).
 */
export async function deliverTempPassword(params: {
  email: string;
  tempPassword: string;
  expiresAt: string;
}): Promise<{ channel: "console" }> {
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
