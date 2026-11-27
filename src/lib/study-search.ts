import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookCharacters,
  bookContentEntries,
  bookNotes,
  bookQuotes,
  books,
  libraries,
} from "@/lib/db/schema";
import { parseBookCharacters } from "@/lib/catalogs/book-characters";
import {
  ELEMENT_KINDS,
  POINT_KINDS,
  STRUCTURE_KINDS,
  pageRangeText,
  studyLabel,
} from "@/lib/catalogs/study-catalogs";

export const STUDY_KINDS = [
  "characters",
  "quotes",
  "notes",
  "entries",
  "summaries",
] as const;
export type StudySearchKind = (typeof STUDY_KINDS)[number];

export type StudyHit = {
  Kind: StudySearchKind;
  ItemID: string;
  BookID: string;
  BookTitle: string;
  BookAuthor: string;
  Title: string;
  Text: string;
  Meta: string;
  ModifiedDateTime: string;
};

function fold(s: string): string {
  return s
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u064B-\u0652\u200c]/g, "")
    .toLowerCase();
}

/** All reading-study items of the owner's books, optionally filtered by text and kind. */
export async function searchStudy(params: {
  ownerUserID: string;
  query?: string;
  kind?: StudySearchKind | "";
  limit?: number;
}): Promise<{ hits: StudyHit[]; counts: Record<StudySearchKind, number> }> {
  const ownedBooks = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      Characters: books.Characters,
      ReadingNotes: books.ReadingNotes,
      Quotes: books.Quotes,
      PlotSummary: books.PlotSummary,
      ReaderTakeaways: books.ReaderTakeaways,
      LastingImpression: books.LastingImpression,
      PersonalEvaluation: books.PersonalEvaluation,
      StudyIntro: books.StudyIntro,
      CoreIdea: books.CoreIdea,
      StudyCritique: books.StudyCritique,
      StudyConclusion: books.StudyConclusion,
      ModifiedDateTime: books.ModifiedDateTime,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        eq(libraries.OwnerUserID, params.ownerUserID),
      ),
    );

  const byID = new Map(ownedBooks.map((b) => [b.BookID, b]));
  const ids = [...byID.keys()];
  const all: StudyHit[] = [];
  const base = (bookID: string) => {
    const b = byID.get(bookID)!;
    return { BookID: bookID, BookTitle: b.Title, BookAuthor: b.Author };
  };

  if (ids.length > 0) {
    const [chars, quotes, notes, entries] = await Promise.all([
      db.select().from(bookCharacters).where(inArray(bookCharacters.BookID, ids)),
      db.select().from(bookQuotes).where(inArray(bookQuotes.BookID, ids)),
      db.select().from(bookNotes).where(inArray(bookNotes.BookID, ids)),
      db
        .select()
        .from(bookContentEntries)
        .where(inArray(bookContentEntries.BookID, ids)),
    ]);
    const charNames = new Set<string>();
    for (const c of chars) {
      charNames.add(`${c.BookID}:${c.Name.trim()}`);
      all.push({
        Kind: "characters",
        ItemID: c.BookCharacterID,
        ...base(c.BookID),
        Title: c.Name,
        Text: [c.AlternateName, c.Occupation, c.Residence, c.Notes]
          .filter((s) => s.trim())
          .join(" · "),
        Meta: studyLabel(ELEMENT_KINDS, c.ElementType || "character"),
        ModifiedDateTime: c.ModifiedDateTime,
      });
    }
    for (const b of ownedBooks) {
      for (const [i, c] of parseBookCharacters(b.Characters).entries()) {
        const name = (c.name ?? "").trim();
        if (!name || charNames.has(`${b.BookID}:${name}`)) continue;
        all.push({
          Kind: "characters",
          ItemID: `${b.BookID}:legacy:${i}`,
          ...base(b.BookID),
          Title: name,
          Text: [c.age, c.note].filter((s) => (s ?? "").trim()).join(" · "),
          Meta: studyLabel(ELEMENT_KINDS, "character"),
          ModifiedDateTime: b.ModifiedDateTime,
        });
      }
    }
    for (const q of quotes) {
      all.push({
        Kind: "quotes",
        ItemID: q.BookQuoteID,
        ...base(q.BookID),
        Title: [q.Title, pageRangeText(q.PageNumber, q.PageTo)].filter(Boolean).join(" · "),
        Text: [q.Text, q.PersonalNote].filter((s) => s.trim()).join(" · "),
        Meta: studyLabel(POINT_KINDS, q.QuoteType || "quote"),
        ModifiedDateTime: q.ModifiedDateTime,
      });
    }
    for (const n of notes) {
      all.push({
        Kind: "notes",
        ItemID: n.BookNoteID,
        ...base(n.BookID),
        Title: [n.Title, pageRangeText(n.PageFrom, n.PageTo)].filter(Boolean).join(" · "),
        Text: [n.Body, n.Description].filter((s) => s.trim()).join(" · "),
        Meta: studyLabel(POINT_KINDS, n.NoteType),
        ModifiedDateTime: n.ModifiedDateTime,
      });
    }
    for (const e of entries) {
      all.push({
        Kind: "entries",
        ItemID: e.BookContentEntryID,
        ...base(e.BookID),
        Title: e.Title,
        Text: [e.Summary, e.Notes].filter((s) => s.trim()).join(" · "),
        Meta: studyLabel(STRUCTURE_KINDS, e.EntryType),
        ModifiedDateTime: e.ModifiedDateTime,
      });
    }
  }

  const summaryFields = [
    ["StudyIntro", "معرفی و موضوع اصلی"],
    ["CoreIdea", "ایدهٔ محوری"],
    ["PlotSummary", "خلاصهٔ کلی"],
    ["PersonalEvaluation", "تحلیل شخصی"],
    ["StudyCritique", "نقد"],
    ["ReaderTakeaways", "آموخته‌ها"],
    ["LastingImpression", "تأثیر"],
    ["StudyConclusion", "جمع‌بندی"],
    ["ReadingNotes", "یادداشت مطالعه"],
    ["Quotes", "نقل‌قول"],
  ] as const;
  for (const b of ownedBooks) {
    for (const [field, label] of summaryFields) {
      const text = (b[field] ?? "").trim();
      if (!text) continue;
      all.push({
        Kind: field === "Quotes" ? "quotes" : "summaries",
        ItemID: `${b.BookID}:${field}`,
        ...base(b.BookID),
        Title: label,
        Text: text,
        Meta: "",
        ModifiedDateTime: b.ModifiedDateTime,
      });
    }
  }

  const q = fold((params.query ?? "").trim());
  const matched = q
    ? all.filter((h) =>
        fold(`${h.Title} ${h.Text} ${h.Meta} ${h.BookTitle}`).includes(q),
      )
    : all;

  const counts = Object.fromEntries(STUDY_KINDS.map((k) => [k, 0])) as Record<
    StudySearchKind,
    number
  >;
  for (const h of matched) counts[h.Kind] += 1;

  const hits = (params.kind ? matched.filter((h) => h.Kind === params.kind) : matched)
    .sort((a, b) => {
      if (q) {
        const at = fold(a.Title).includes(q) ? 0 : 1;
        const bt = fold(b.Title).includes(q) ? 0 : 1;
        if (at !== bt) return at - bt;
      }
      return b.ModifiedDateTime.localeCompare(a.ModifiedDateTime);
    })
    .slice(0, params.limit ?? 300);

  return { hits, counts };
}
