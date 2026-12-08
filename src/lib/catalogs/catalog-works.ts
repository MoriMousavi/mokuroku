import { z } from "zod";

/** A book recorded on a person or publisher, before it is a library copy. */
export type CatalogWork = {
  Title: string;
  Publisher: string;
  Translator: string;
};

export const catalogWorkSchema = z.union([
  z.string().max(300),
  z
    .object({
      title: z.string().max(300).optional(),
      Title: z.string().max(300).optional(),
      publisher: z.string().max(300).optional(),
      Publisher: z.string().max(300).optional(),
      translator: z.string().max(300).optional(),
      Translator: z.string().max(300).optional(),
    })
    .passthrough(),
]);

export function normalizeCatalogWorks(input: unknown): CatalogWork[] {
  if (!Array.isArray(input)) return [];
  const out: CatalogWork[] = [];
  for (const item of input) {
    if (typeof item === "string") {
      const title = item.trim();
      if (title) {
        out.push({ Title: title.slice(0, 300), Publisher: "", Translator: "" });
      }
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const title = String(row.Title ?? row.title ?? "").trim();
    if (!title) continue;
    out.push({
      Title: title.slice(0, 300),
      Publisher: String(row.Publisher ?? row.publisher ?? "")
        .trim()
        .slice(0, 300),
      Translator: String(row.Translator ?? row.translator ?? "")
        .trim()
        .slice(0, 300),
    });
  }
  return out.slice(0, 80);
}

export function parseCatalogWorks(raw: string | null | undefined): CatalogWork[] {
  if (!raw?.trim()) return [];
  try {
    return normalizeCatalogWorks(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

export function serializeCatalogWorks(works: CatalogWork[]): string {
  return JSON.stringify(normalizeCatalogWorks(works));
}

/** Title, then publisher, then translator. Empty parts are left out. */
export function formatCatalogWork(work: {
  Title: string;
  Publisher?: string;
  Translator?: string;
}): string {
  return [work.Title, work.Publisher, work.Translator]
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(" — ");
}
