import type { TrimSize } from "@/lib/catalogs/book-catalogs";

/** Display width of a spine (rem), from page count with floor/ceiling. */
export function spineWidthRem(pageCount: number | null | undefined): number {
  const pages = Number(pageCount);
  if (!Number.isFinite(pages) || pages <= 0) return 0.95;
  // ~0.0022 rem per page ≈ realistic shelf thickness, then clamp.
  const raw = 0.55 + pages * 0.0022;
  return Math.min(2.4, Math.max(0.78, raw));
}

/** Cover/spine height (rem) from trim size — وزیری taller than رقعی. */
export function spineHeightRem(trimSize: string | null | undefined): number {
  const key = (trimSize ?? "").trim().toLowerCase();
  const map: Record<string, number> = {
    jibi: 3.6,
    paltoi: 3.85,
    a5: 3.9,
    roghei: 4.35,
    kheshti: 4.2,
    vaziri: 5.1,
    rahli: 5.55,
    soltani: 5.9,
    a4: 5.7,
  };
  if (key in map) return map[key]!;
  // Free-text Persian labels
  if (trimSize?.includes("وزیری")) return 5.1;
  if (trimSize?.includes("رقعی")) return 4.35;
  if (trimSize?.includes("رحلی")) return 5.55;
  if (trimSize?.includes("جیبی")) return 3.6;
  return 4.55;
}

export function isMultiVolumeEdition(
  volumeNumber: string | null | undefined,
  totalVolumes: string | null | undefined,
): boolean {
  const total = Number(String(totalVolumes ?? "").replace(/[^\d]/g, ""));
  const vol = String(volumeNumber ?? "").trim();
  if (Number.isFinite(total) && total > 1) return true;
  return Boolean(vol) && vol !== "1" && vol !== "۰" && vol !== "١";
}

/** Grapheme-safe truncation so Persian words aren't sliced mid-character. */
export function truncateSpineTitle(title: string, maxGraphemes = 18): string {
  const cleaned = title.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  const Segmenter = (Intl as unknown as {
    Segmenter?: new (
      locale: string,
      options: { granularity: string },
    ) => { segment: (input: string) => Iterable<{ segment: string }> };
  }).Segmenter;
  const graphemes = Segmenter
    ? Array.from(
        new Segmenter("fa", { granularity: "grapheme" }).segment(cleaned),
        (s) => s.segment,
      )
    : Array.from(cleaned);
  if (graphemes.length <= maxGraphemes) return cleaned;
  return `${graphemes.slice(0, Math.max(1, maxGraphemes - 1)).join("")}…`;
}

export function defaultTrimSize(): TrimSize {
  return "roghei";
}
