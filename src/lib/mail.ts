/**
 * Delivery stub for invite / temp passwords.
 * Local & free path: log clearly to the server console (no paid SMS/OTP).
 * Hosted / production: never log the password itself (SMTP should deliver it).
 */
export async function deliverTempPassword(params: {
  email: string;
  tempPassword: string;
  expiresAt: string;
}): Promise<{ channel: "console" }> {
  const hosted =
    Boolean(process.env.DATABASE_URL?.trim()) ||
    process.env.NODE_ENV === "production";

  if (hosted) {
    console.log(
      `[mokuroku] Temporary password issued for ${params.email} (expires ${params.expiresAt}; value not logged)`,
    );
    return { channel: "console" };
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
