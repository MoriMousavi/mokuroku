/** Detect dominant script so shelf/cover titles get the right base direction. */
export function titleDirection(text: string): "rtl" | "ltr" {
  const t = text.trim();
  if (!t) return "rtl";
  let rtl = 0;
  let ltr = 0;
  for (const ch of t) {
    const code = ch.codePointAt(0) ?? 0;
    // Arabic / Persian / Hebrew blocks
    if (
      (code >= 0x0600 && code <= 0x06ff) ||
      (code >= 0x0750 && code <= 0x077f) ||
      (code >= 0x08a0 && code <= 0x08ff) ||
      (code >= 0xfb50 && code <= 0xfdff) ||
      (code >= 0xfe70 && code <= 0xfeff) ||
      (code >= 0x0590 && code <= 0x05ff)
    ) {
      rtl += 1;
      continue;
    }
    if (
      (code >= 0x0041 && code <= 0x005a) ||
      (code >= 0x0061 && code <= 0x007a) ||
      (code >= 0x00c0 && code <= 0x024f)
    ) {
      ltr += 1;
    }
  }
  if (rtl === 0 && ltr === 0) return "rtl";
  return rtl >= ltr ? "rtl" : "ltr";
}
