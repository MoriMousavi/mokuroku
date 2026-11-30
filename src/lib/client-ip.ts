/**
 * Client IP for rate limiting. Client-supplied X-Forwarded-For entries are
 * prepended and the platform proxy appends the real peer, so the entry
 * TRUSTED_PROXY_HOPS from the right is the one that cannot be forged
 * (default 1 = the last entry). X-Real-IP is only a fallback.
 */
export function clientIpFromHeaders(headers: Headers): string {
  const hops = Math.max(
    1,
    Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? "1", 10) || 1,
  );
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      const picked = parts[Math.max(0, parts.length - hops)]!;
      return picked.slice(0, 64);
    }
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown";
}

export function clientIpFromRequest(request: Request): string {
  return clientIpFromHeaders(request.headers);
}
