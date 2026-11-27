import { and, eq, like } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, libraries } from "@/lib/db/schema";
import {
  parseStringList,
  serializeStringList,
} from "@/lib/catalogs/book-catalogs";

export type KeywordStat = { Keyword: string; BookCount: number };

async function ownerKeywordRows(ownerUserID: string, contains?: string) {
  const conditions = [
    eq(books.IsActive, true),
    eq(libraries.IsActive, true),
    eq(libraries.OwnerUserID, ownerUserID),
  ];
  if (contains) conditions.push(like(books.KeywordsJson, `%${contains}%`));
  return db
    .select({ BookID: books.BookID, KeywordsJson: books.KeywordsJson })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(and(...conditions));
}

export async function listKeywords(ownerUserID: string): Promise<KeywordStat[]> {
  const counts = new Map<string, number>();
  for (const row of await ownerKeywordRows(ownerUserID)) {
    for (const k of new Set(parseStringList(row.KeywordsJson))) {
      const key = k.trim();
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([Keyword, BookCount]) => ({ Keyword, BookCount }))
    .sort(
      (a, b) => b.BookCount - a.BookCount || a.Keyword.localeCompare(b.Keyword, "fa"),
    );
}

/** Rename (to = new name) or remove (to = null) a keyword on every owned book. */
export async function rewriteKeyword(
  ownerUserID: string,
  from: string,
  to: string | null,
): Promise<number> {
  const source = from.trim();
  const target = to?.trim() ?? null;
  if (!source) return 0;
  const now = new Date().toISOString();
  let changed = 0;
  for (const row of await ownerKeywordRows(ownerUserID, source)) {
    const list = parseStringList(row.KeywordsJson);
    if (!list.includes(source)) continue;
    const next: string[] = [];
    for (const k of list) {
      const value = k === source ? target : k;
      if (value && !next.includes(value)) next.push(value);
    }
    await db
      .update(books)
      .set({
        KeywordsJson: serializeStringList(next),
        ModifiedBy: ownerUserID,
        ModifiedDateTime: now,
      })
      .where(eq(books.BookID, row.BookID));
    changed++;
  }
  return changed;
}
