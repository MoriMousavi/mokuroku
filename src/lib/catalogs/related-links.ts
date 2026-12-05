import { parseStringList } from "@/lib/catalogs/book-catalogs";

export type RelatedLink = { Label: string; Url: string };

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
      const url = String((item as RelatedLink).Url ?? "").trim();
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
      Url: l.Url.trim().slice(0, 500),
    }))
    .filter((l) => l.Label || l.Url)
    .slice(0, 20);
  return JSON.stringify(clean);
}
