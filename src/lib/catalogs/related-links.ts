import { parseStringList } from "@/lib/catalogs/book-catalogs";

export type RelatedLink = { Label: string; Url: string };

/** Keep only http(s) links; drop javascript:/data:/etc. */
export function sanitizeRelatedLinkUrl(raw: string): string {
  const url = raw.trim().slice(0, 500);
  if (!url) return "";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

export function parseRelatedLinks(raw: string | null | undefined): RelatedLink[] {
  const text = (raw ?? "").trim();
  if (!text || text === "[]") return [];
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: RelatedLink[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const label = String((item as RelatedLink).Label ?? "").trim();
      const url = sanitizeRelatedLinkUrl(
        String((item as RelatedLink).Url ?? ""),
      );
      if (!label && !url) continue;
      out.push({ Label: label || url, Url: url });
    }
    return out.slice(0, 20);
  } catch {
    // Legacy: treat as label-only strings.
    return parseStringList(text).map((label) => ({ Label: label, Url: "" }));
  }
}

export function serializeRelatedLinks(links: RelatedLink[]): string {
  const clean = links
    .map((l) => ({
      Label: l.Label.trim().slice(0, 200),
      Url: sanitizeRelatedLinkUrl(l.Url),
    }))
    .filter((l) => l.Label || l.Url)
    .slice(0, 20);
  return JSON.stringify(clean);
}
