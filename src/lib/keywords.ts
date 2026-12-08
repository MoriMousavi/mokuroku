import { createHash, randomUUID } from "node:crypto";
import { and, asc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookKeywords,
  books,
  keywords,
  libraries,
  type Keyword,
} from "@/lib/db/schema";
import {
  parseStringList,
  serializeStringList,
} from "@/lib/catalogs/book-catalogs";

export type KeywordStat = {
  KeywordID: string;
  Term: string;
  Meaning: string;
  NameEn: string;
  BookCount: number;
};

/** @deprecated legacy string-only shape kept for topics/genres tag listing */
export type TagValueStat = { Keyword: string; BookCount: number };

export type TagField = "keywords" | "topics" | "genres";

export type KeywordRef = {
  KeywordID: string;
  Term: string;
  Meaning: string;
  NameEn: string;
};

/** Collapse whitespace; identity compare uses exact Term+Meaning after this. */
export function normalizeKeywordText(value: string): string {
  return value.replace(/\u200c/g, "").replace(/\s+/g, " ").trim();
}

export function keywordIdentityKey(term: string, meaning: string): string {
  const payload = `${normalizeKeywordText(term)}\0${normalizeKeywordText(meaning)}`;
  return createHash("sha256").update(payload).digest("hex").slice(0, 40);
}

function displayLabel(row: Pick<Keyword, "Term" | "Meaning">): string {
  const term = row.Term.trim();
  const meaning = row.Meaning.trim();
  if (!meaning) return term;
  const snippet =
    meaning.length > 48 ? `${meaning.slice(0, 48).trim()}…` : meaning;
  return `${term} — ${snippet}`;
}

export async function listTagValues(
  ownerUserID: string,
  field: TagField,
): Promise<TagValueStat[]> {
  if (field === "keywords") {
    const rows = await listKeywords(ownerUserID);
    return rows.map((r) => ({
      Keyword: displayLabel(r),
      BookCount: r.BookCount,
    }));
  }
  const bookRows = await db
    .select({ TopicsJson: books.TopicsJson, GenresJson: books.GenresJson })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
      ),
    );
  const counts = new Map<string, number>();
  for (const row of bookRows) {
    const source = field === "genres" ? row.GenresJson : row.TopicsJson;
    for (const k of new Set(parseStringList(source))) {
      const key = k.trim();
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([Keyword, BookCount]) => ({ Keyword, BookCount }))
    .sort(
      (a, b) =>
        b.BookCount - a.BookCount || a.Keyword.localeCompare(b.Keyword, "fa"),
    );
}

export async function listPrimaryCategories(
  ownerUserID: string,
): Promise<string[]> {
  const rows = await db
    .selectDistinct({ PrimaryCategory: books.PrimaryCategory })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(eq(books.IsActive, true), eq(libraries.OwnerUserID, ownerUserID)),
    );
  return rows
    .map((r) => (r.PrimaryCategory ?? "").trim())
    .filter(Boolean);
}

export async function listStorageLocations(
  ownerUserID: string,
): Promise<string[]> {
  const rows = await db
    .selectDistinct({ StorageLocation: books.StorageLocation })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
      ),
    );
  return rows
    .map((r) => (r.StorageLocation ?? "").trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "fa"));
}

async function bookCountsByKeyword(
  ownerUserID: string,
  keywordIDs: string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (keywordIDs.length === 0) return counts;
  const rows = await db
    .select({
      KeywordID: bookKeywords.KeywordID,
      BookCount: sql<number>`count(distinct ${bookKeywords.BookID})`,
    })
    .from(bookKeywords)
    .innerJoin(books, eq(books.BookID, bookKeywords.BookID))
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        inArray(bookKeywords.KeywordID, keywordIDs),
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
      ),
    )
    .groupBy(bookKeywords.KeywordID);
  for (const row of rows) {
    counts.set(row.KeywordID, Number(row.BookCount ?? 0));
  }
  return counts;
}

/** One-time backfill: KeywordsJson strings → Keyword rows (Term, empty Meaning). */
export async function migrateLegacyKeywords(
  ownerUserID: string,
): Promise<void> {
  const rows = await db
    .select({
      BookID: books.BookID,
      KeywordsJson: books.KeywordsJson,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
      ),
    );

  const linked = await db
    .select({ BookID: bookKeywords.BookID })
    .from(bookKeywords)
    .innerJoin(books, eq(books.BookID, bookKeywords.BookID))
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(libraries.OwnerUserID, ownerUserID),
        eq(books.IsActive, true),
      ),
    );
  const alreadyLinked = new Set(linked.map((r) => r.BookID));

  for (const row of rows) {
    const terms = [
      ...new Set(parseStringList(row.KeywordsJson).map((t) => normalizeKeywordText(t)).filter(Boolean)),
    ];
    if (terms.length === 0) continue;
    if (alreadyLinked.has(row.BookID)) continue;

    const ids: string[] = [];
    for (const term of terms) {
      const kw = await findOrCreateKeyword({
        ownerUserID,
        term,
        meaning: "",
        nameEn: "",
      });
      ids.push(kw.KeywordID);
    }
    await setBookKeywords(row.BookID, ownerUserID, ids);
  }
}

export async function listKeywords(
  ownerUserID: string,
  query?: string,
): Promise<KeywordStat[]> {
  await migrateLegacyKeywords(ownerUserID).catch(() => undefined);

  const q = normalizeKeywordText(query ?? "");
  const conditions = [
    eq(keywords.OwnerUserID, ownerUserID),
    eq(keywords.IsActive, true),
  ];
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        ilike(keywords.Term, pattern),
        ilike(keywords.Meaning, pattern),
        ilike(keywords.NameEn, pattern),
      )!,
    );
  }

  const rows = await db
    .select()
    .from(keywords)
    .where(and(...conditions))
    .orderBy(asc(keywords.Term), asc(keywords.Meaning));

  const counts = await bookCountsByKeyword(
    ownerUserID,
    rows.map((r) => r.KeywordID),
  );

  return rows
    .map((r) => ({
      KeywordID: r.KeywordID,
      Term: r.Term,
      Meaning: r.Meaning,
      NameEn: r.NameEn,
      BookCount: counts.get(r.KeywordID) ?? 0,
    }))
    .sort(
      (a, b) =>
        b.BookCount - a.BookCount ||
        a.Term.localeCompare(b.Term, "fa") ||
        a.Meaning.localeCompare(b.Meaning, "fa"),
    );
}

export async function findKeywordByIdentity(
  ownerUserID: string,
  term: string,
  meaning: string,
): Promise<Keyword | null> {
  const Term = normalizeKeywordText(term);
  if (!Term) return null;
  const IdentityKey = keywordIdentityKey(Term, meaning);
  const row = await db
    .select()
    .from(keywords)
    .where(
      and(
        eq(keywords.OwnerUserID, ownerUserID),
        eq(keywords.IdentityKey, IdentityKey),
      ),
    )
    .limit(1)
    .then((rows) => rows[0] ?? null);
  return row;
}

export async function findOrCreateKeyword(input: {
  ownerUserID: string;
  term: string;
  meaning: string;
  nameEn?: string;
}): Promise<Keyword> {
  const Term = normalizeKeywordText(input.term);
  const Meaning = normalizeKeywordText(input.meaning);
  const NameEn = normalizeKeywordText(input.nameEn ?? "");
  if (!Term) throw new Error("term_required");

  const existing = await findKeywordByIdentity(
    input.ownerUserID,
    Term,
    Meaning,
  );
  if (existing) {
    if (!existing.IsActive || (NameEn && !existing.NameEn && NameEn !== existing.NameEn)) {
      const now = new Date().toISOString();
      await db
        .update(keywords)
        .set({
          IsActive: true,
          NameEn: existing.NameEn || NameEn,
          ModifiedBy: input.ownerUserID,
          ModifiedDateTime: now,
        })
        .where(eq(keywords.KeywordID, existing.KeywordID));
      return {
        ...existing,
        IsActive: true,
        NameEn: existing.NameEn || NameEn,
        ModifiedBy: input.ownerUserID,
        ModifiedDateTime: now,
      };
    }
    return existing;
  }

  const now = new Date().toISOString();
  const row: Keyword = {
    KeywordID: randomUUID(),
    OwnerUserID: input.ownerUserID,
    Term,
    Meaning,
    IdentityKey: keywordIdentityKey(Term, Meaning),
    NameEn,
    IsActive: true,
    CreatedBy: input.ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: input.ownerUserID,
    ModifiedDateTime: now,
  };
  await db.insert(keywords).values(row);
  return row;
}

export async function createKeyword(input: {
  ownerUserID: string;
  term: string;
  meaning: string;
  nameEn?: string;
}): Promise<{ keyword: Keyword; created: boolean }> {
  const Term = normalizeKeywordText(input.term);
  const Meaning = normalizeKeywordText(input.meaning);
  if (!Term) throw new Error("term_required");
  if (!Meaning) throw new Error("meaning_required");

  const existing = await findKeywordByIdentity(
    input.ownerUserID,
    Term,
    Meaning,
  );
  if (existing?.IsActive) {
    return { keyword: existing, created: false };
  }
  const keyword = await findOrCreateKeyword({
    ownerUserID: input.ownerUserID,
    term: Term,
    meaning: Meaning,
    nameEn: input.nameEn,
  });
  return { keyword, created: true };
}

export async function updateKeyword(input: {
  ownerUserID: string;
  keywordID: string;
  term?: string;
  meaning?: string;
  nameEn?: string;
}): Promise<Keyword> {
  const row = await db
    .select()
    .from(keywords)
    .where(
      and(
        eq(keywords.KeywordID, input.keywordID),
        eq(keywords.OwnerUserID, input.ownerUserID),
        eq(keywords.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0] ?? null);
  if (!row) throw new Error("not_found");

  const Term =
    input.term !== undefined ? normalizeKeywordText(input.term) : row.Term;
  const Meaning =
    input.meaning !== undefined
      ? normalizeKeywordText(input.meaning)
      : row.Meaning;
  const NameEn =
    input.nameEn !== undefined
      ? normalizeKeywordText(input.nameEn)
      : row.NameEn;
  if (!Term) throw new Error("term_required");
  if (!Meaning) throw new Error("meaning_required");

  const clash = await findKeywordByIdentity(input.ownerUserID, Term, Meaning);
  if (clash && clash.KeywordID !== row.KeywordID && clash.IsActive) {
    throw new Error("duplicate_identity");
  }

  const IdentityKey = keywordIdentityKey(Term, Meaning);
  const now = new Date().toISOString();
  await db
    .update(keywords)
    .set({
      Term,
      Meaning,
      IdentityKey,
      NameEn,
      ModifiedBy: input.ownerUserID,
      ModifiedDateTime: now,
    })
    .where(eq(keywords.KeywordID, row.KeywordID));

  await syncKeywordsJsonForKeyword(row.KeywordID, input.ownerUserID);

  return {
    ...row,
    Term,
    Meaning,
    IdentityKey,
    NameEn,
    ModifiedBy: input.ownerUserID,
    ModifiedDateTime: now,
  };
}

export async function deactivateKeyword(
  ownerUserID: string,
  keywordID: string,
): Promise<void> {
  const row = await db
    .select()
    .from(keywords)
    .where(
      and(
        eq(keywords.KeywordID, keywordID),
        eq(keywords.OwnerUserID, ownerUserID),
        eq(keywords.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0] ?? null);
  if (!row) throw new Error("not_found");

  const now = new Date().toISOString();
  await db
    .delete(bookKeywords)
    .where(eq(bookKeywords.KeywordID, keywordID));
  await db
    .update(keywords)
    .set({
      IsActive: false,
      ModifiedBy: ownerUserID,
      ModifiedDateTime: now,
    })
    .where(eq(keywords.KeywordID, keywordID));

  // Refresh denormalized KeywordsJson on formerly linked books.
  const ownedBooks = await db
    .select({ BookID: books.BookID })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(libraries.OwnerUserID, ownerUserID),
        eq(books.IsActive, true),
      ),
    );
  for (const b of ownedBooks) {
    await syncBookKeywordsJson(b.BookID);
  }
}

/** Legacy rename/remove by Term string across JSON + Keyword rows with empty Meaning. */
export async function rewriteKeyword(
  ownerUserID: string,
  from: string,
  to: string | null,
): Promise<number> {
  const source = normalizeKeywordText(from);
  const target = to == null ? null : normalizeKeywordText(to);
  if (!source) return 0;

  const matches = await db
    .select()
    .from(keywords)
    .where(
      and(
        eq(keywords.OwnerUserID, ownerUserID),
        eq(keywords.IsActive, true),
        eq(keywords.Term, source),
      ),
    );

  let changed = 0;
  if (target === null) {
    for (const row of matches) {
      await deactivateKeyword(ownerUserID, row.KeywordID);
      changed++;
    }
  } else if (target && target !== source) {
    for (const row of matches) {
      try {
        await updateKeyword({
          ownerUserID,
          keywordID: row.KeywordID,
          term: target,
          meaning: row.Meaning || target,
        });
        changed++;
      } catch {
        /* duplicate identity — skip */
      }
    }
  }

  // Also rewrite any remaining legacy JSON-only mentions.
  const bookRows = await db
    .select({ BookID: books.BookID, KeywordsJson: books.KeywordsJson })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.OwnerUserID, ownerUserID),
        ilike(books.KeywordsJson, `%${source}%`),
      ),
    );
  const now = new Date().toISOString();
  for (const row of bookRows) {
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

export async function listBookKeywordRefs(
  bookID: string,
  ownerUserID: string,
): Promise<KeywordRef[]> {
  const rows = await db
    .select({
      KeywordID: keywords.KeywordID,
      Term: keywords.Term,
      Meaning: keywords.Meaning,
      NameEn: keywords.NameEn,
      SortOrder: bookKeywords.SortOrder,
    })
    .from(bookKeywords)
    .innerJoin(keywords, eq(keywords.KeywordID, bookKeywords.KeywordID))
    .where(
      and(
        eq(bookKeywords.BookID, bookID),
        eq(keywords.OwnerUserID, ownerUserID),
        eq(keywords.IsActive, true),
      ),
    )
    .orderBy(asc(bookKeywords.SortOrder), asc(keywords.Term));

  return rows.map((r) => ({
    KeywordID: r.KeywordID,
    Term: r.Term,
    Meaning: r.Meaning,
    NameEn: r.NameEn,
  }));
}

export async function setBookKeywords(
  bookID: string,
  ownerUserID: string,
  keywordIDs: string[],
): Promise<KeywordRef[]> {
  const unique = [...new Set(keywordIDs.map((id) => id.trim()).filter(Boolean))];
  let owned: Keyword[] = [];
  if (unique.length > 0) {
    owned = await db
      .select()
      .from(keywords)
      .where(
        and(
          eq(keywords.OwnerUserID, ownerUserID),
          eq(keywords.IsActive, true),
          inArray(keywords.KeywordID, unique),
        ),
      );
  }
  const byId = new Map(owned.map((k) => [k.KeywordID, k]));
  const ordered = unique.filter((id) => byId.has(id));

  await db.delete(bookKeywords).where(eq(bookKeywords.BookID, bookID));
  const now = new Date().toISOString();
  if (ordered.length > 0) {
    await db.insert(bookKeywords).values(
      ordered.map((KeywordID, SortOrder) => ({
        BookKeywordID: randomUUID(),
        BookID: bookID,
        KeywordID,
        SortOrder,
        CreatedBy: ownerUserID,
        CreatedDateTime: now,
      })),
    );
  }

  await syncBookKeywordsJson(bookID);
  return ordered.map((id) => {
    const k = byId.get(id)!;
    return {
      KeywordID: k.KeywordID,
      Term: k.Term,
      Meaning: k.Meaning,
      NameEn: k.NameEn,
    };
  });
}

/** Resolve UI payload: prefer keywordIDs; else legacy string terms → Term + empty Meaning. */
export async function resolveKeywordIDsForBook(input: {
  ownerUserID: string;
  keywordIDs?: string[];
  legacyTerms?: string[];
}): Promise<string[]> {
  if (input.keywordIDs !== undefined) {
    return [...new Set(input.keywordIDs.map((id) => id.trim()).filter(Boolean))];
  }
  if (!input.legacyTerms) return [];
  const ids: string[] = [];
  for (const raw of input.legacyTerms) {
    const term = normalizeKeywordText(raw);
    if (!term) continue;
    const kw = await findOrCreateKeyword({
      ownerUserID: input.ownerUserID,
      term,
      meaning: "",
      nameEn: "",
    });
    ids.push(kw.KeywordID);
  }
  return [...new Set(ids)];
}

async function syncBookKeywordsJson(bookID: string): Promise<void> {
  const rows = await db
    .select({
      Term: keywords.Term,
      Meaning: keywords.Meaning,
      SortOrder: bookKeywords.SortOrder,
    })
    .from(bookKeywords)
    .innerJoin(keywords, eq(keywords.KeywordID, bookKeywords.KeywordID))
    .where(
      and(eq(bookKeywords.BookID, bookID), eq(keywords.IsActive, true)),
    )
    .orderBy(asc(bookKeywords.SortOrder));

  // Denormalize searchable labels (term — meaning) while keeping unique entries.
  const labels = rows.map((r) => displayLabel(r));
  await db
    .update(books)
    .set({ KeywordsJson: serializeStringList(labels) })
    .where(eq(books.BookID, bookID));
}

async function syncKeywordsJsonForKeyword(
  keywordID: string,
  ownerUserID: string,
): Promise<void> {
  const links = await db
    .select({ BookID: bookKeywords.BookID })
    .from(bookKeywords)
    .innerJoin(books, eq(books.BookID, bookKeywords.BookID))
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(bookKeywords.KeywordID, keywordID),
        eq(libraries.OwnerUserID, ownerUserID),
      ),
    );
  for (const link of links) {
    await syncBookKeywordsJson(link.BookID);
  }
}
