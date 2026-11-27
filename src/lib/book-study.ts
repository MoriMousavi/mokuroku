import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, isNull, max, or } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookCharacters,
  bookContentEntries,
  bookNotes,
  bookQuotes,
  bookStudyLinks,
} from "@/lib/db/schema";
import { isCountryCode } from "@/lib/catalogs/countries";
import { getOwnedBookForUser } from "@/lib/books";

/** Suggested structure node kinds; EntryType also accepts any short custom label. */
export const CONTENT_ENTRY_TYPES = [
  "book",
  "part",
  "chapter",
  "topic",
  "idea",
  "supplement",
  "story",
  "act",
  "path",
  "other",
] as const;

export const NOTE_TYPES = [
  "idea",
  "tip",
  "fact",
  "info",
  "question",
  "impression",
  "critique",
  "argument",
  "other",
] as const;

export const QUOTE_TYPES = ["quote", "aphorism", "proverb", "poem"] as const;

export const ELEMENT_TYPES = [
  "character",
  "person",
  "place",
  "event",
  "concept",
  "theory",
  "organization",
  "work",
] as const;

export const CHARACTER_ROLES = ["main", "secondary", "supporting"] as const;
export const CHARACTER_GENDERS = ["female", "male", "other"] as const;

export type StudyKind = "entries" | "notes" | "quotes" | "characters";
export const STUDY_KINDS: readonly StudyKind[] = [
  "entries",
  "notes",
  "quotes",
  "characters",
];

export type BookCharacterView = {
  BookCharacterID: string;
  ElementType: string;
  Name: string;
  AlternateName: string;
  Gender: string;
  Age: string;
  Nationality: string;
  Residence: string;
  Occupation: string;
  Role: string;
  Notes: string;
  SortOrder: number;
};

export type ContentEntryView = {
  BookContentEntryID: string;
  ParentEntryID: string | null;
  Title: string;
  EntryType: string;
  ChapterNumber: string;
  PageFrom: string;
  PageTo: string;
  Summary: string;
  Notes: string;
  SortOrder: number;
};

export type BookNoteView = {
  BookNoteID: string;
  BookContentEntryID: string | null;
  Title: string;
  Body: string;
  NoteType: string;
  Description: string;
  PageFrom: string;
  PageTo: string;
  SortOrder: number;
  CreatedDateTime: string;
};

export type BookQuoteView = {
  BookQuoteID: string;
  BookContentEntryID: string | null;
  QuoteType: string;
  Title: string;
  Text: string;
  PageNumber: string;
  PageTo: string;
  PersonalNote: string;
  SortOrder: number;
  CreatedDateTime: string;
};

export type StudyLinkView = {
  BookStudyLinkID: string;
  SourceKind: StudyKind;
  SourceID: string;
  TargetKind: StudyKind;
  TargetID: string;
};

export type BookStudyView = {
  entries: ContentEntryView[];
  notes: BookNoteView[];
  quotes: BookQuoteView[];
  characters: BookCharacterView[];
  links: StudyLinkView[];
};

async function assertOwner(userID: string, bookID: string) {
  const book = await getOwnedBookForUser(userID, bookID);
  if (!book) throw new Error("not_found");
  return book;
}

function clean(value: string | undefined, limit: number): string {
  return (value ?? "").trim().slice(0, limit);
}

function validType<T extends readonly string[]>(
  list: T,
  value: string | undefined,
): string {
  const v = (value ?? "").trim();
  return v && (list as readonly string[]).includes(v) ? v : "";
}

function pageText(value: string | undefined): string {
  return clean(value, 20);
}

export async function getBookStudy(
  userID: string,
  bookID: string,
): Promise<BookStudyView> {
  await assertOwner(userID, bookID);
  const [entries, notes, quotes, characters, links] = await Promise.all([
    db
      .select({
        BookContentEntryID: bookContentEntries.BookContentEntryID,
        ParentEntryID: bookContentEntries.ParentEntryID,
        Title: bookContentEntries.Title,
        EntryType: bookContentEntries.EntryType,
        ChapterNumber: bookContentEntries.ChapterNumber,
        PageFrom: bookContentEntries.PageFrom,
        PageTo: bookContentEntries.PageTo,
        Summary: bookContentEntries.Summary,
        Notes: bookContentEntries.Notes,
        SortOrder: bookContentEntries.SortOrder,
      })
      .from(bookContentEntries)
      .where(eq(bookContentEntries.BookID, bookID))
      .orderBy(
        asc(bookContentEntries.SortOrder),
        asc(bookContentEntries.CreatedDateTime),
      ),
    db
      .select({
        BookNoteID: bookNotes.BookNoteID,
        BookContentEntryID: bookNotes.BookContentEntryID,
        Title: bookNotes.Title,
        Body: bookNotes.Body,
        NoteType: bookNotes.NoteType,
        Description: bookNotes.Description,
        PageFrom: bookNotes.PageFrom,
        PageTo: bookNotes.PageTo,
        SortOrder: bookNotes.SortOrder,
        CreatedDateTime: bookNotes.CreatedDateTime,
      })
      .from(bookNotes)
      .where(eq(bookNotes.BookID, bookID))
      .orderBy(asc(bookNotes.SortOrder), asc(bookNotes.CreatedDateTime)),
    db
      .select({
        BookQuoteID: bookQuotes.BookQuoteID,
        BookContentEntryID: bookQuotes.BookContentEntryID,
        QuoteType: bookQuotes.QuoteType,
        Title: bookQuotes.Title,
        Text: bookQuotes.Text,
        PageNumber: bookQuotes.PageNumber,
        PageTo: bookQuotes.PageTo,
        PersonalNote: bookQuotes.PersonalNote,
        SortOrder: bookQuotes.SortOrder,
        CreatedDateTime: bookQuotes.CreatedDateTime,
      })
      .from(bookQuotes)
      .where(eq(bookQuotes.BookID, bookID))
      .orderBy(asc(bookQuotes.SortOrder), asc(bookQuotes.CreatedDateTime)),
    db
      .select({
        BookCharacterID: bookCharacters.BookCharacterID,
        ElementType: bookCharacters.ElementType,
        Name: bookCharacters.Name,
        AlternateName: bookCharacters.AlternateName,
        Gender: bookCharacters.Gender,
        Age: bookCharacters.Age,
        Nationality: bookCharacters.Nationality,
        Residence: bookCharacters.Residence,
        Occupation: bookCharacters.Occupation,
        Role: bookCharacters.Role,
        Notes: bookCharacters.Notes,
        SortOrder: bookCharacters.SortOrder,
      })
      .from(bookCharacters)
      .where(eq(bookCharacters.BookID, bookID))
      .orderBy(asc(bookCharacters.SortOrder), asc(bookCharacters.CreatedDateTime)),
    db
      .select({
        BookStudyLinkID: bookStudyLinks.BookStudyLinkID,
        SourceKind: bookStudyLinks.SourceKind,
        SourceID: bookStudyLinks.SourceID,
        TargetKind: bookStudyLinks.TargetKind,
        TargetID: bookStudyLinks.TargetID,
      })
      .from(bookStudyLinks)
      .where(eq(bookStudyLinks.BookID, bookID)),
  ]);
  return {
    entries,
    notes,
    quotes,
    characters: characters.map((c) => ({
      ...c,
      ElementType: c.ElementType || "character",
    })),
    links: links as StudyLinkView[],
  };
}

export type StudyLinkInput = { kind: StudyKind; id: string };

export type StudyItemInput = {
  title?: string;
  entryType?: string;
  summary?: string;
  notes?: string;
  parentID?: string | null;
  chapterNumber?: string;
  pageFrom?: string;
  pageTo?: string;
  body?: string;
  noteType?: string;
  description?: string;
  entryID?: string | null;
  text?: string;
  quoteType?: string;
  pageNumber?: string;
  personalNote?: string;
  elementType?: string;
  name?: string;
  alternateName?: string;
  gender?: string;
  age?: string;
  nationality?: string;
  residence?: string;
  occupation?: string;
  role?: string;
  links?: StudyLinkInput[];
};

function characterValues(input: StudyItemInput) {
  const name = clean(input.name, 120);
  if (!name) throw new Error("title_required");
  const nationality = (input.nationality ?? "").trim();
  return {
    ElementType: validType(ELEMENT_TYPES, input.elementType) || "character",
    Name: name,
    AlternateName: clean(input.alternateName, 120),
    Gender: validType(CHARACTER_GENDERS, input.gender),
    Age: clean(input.age, 40),
    Nationality: isCountryCode(nationality) ? nationality : "",
    Residence: clean(input.residence, 120),
    Occupation: clean(input.occupation, 120),
    Role: validType(CHARACTER_ROLES, input.role),
    Notes: clean(input.notes, 4000),
  };
}

function entryValues(input: StudyItemInput) {
  const title = clean(input.title, 200);
  if (!title) throw new Error("title_required");
  return {
    Title: title,
    EntryType: clean(input.entryType, 40),
    ChapterNumber: clean(input.chapterNumber, 20),
    PageFrom: pageText(input.pageFrom),
    PageTo: pageText(input.pageTo),
    Summary: clean(input.summary, 8000),
    Notes: clean(input.notes, 8000),
  };
}

function noteValues(input: StudyItemInput) {
  const body = clean(input.body, 8000);
  const title = clean(input.title, 200);
  if (!body && !title) throw new Error("body_required");
  return {
    Title: title,
    Body: body,
    NoteType: validType(NOTE_TYPES, input.noteType),
    Description: clean(input.description, 8000),
    PageFrom: pageText(input.pageFrom),
    PageTo: pageText(input.pageTo),
  };
}

function quoteValues(input: StudyItemInput) {
  const text = clean(input.text, 8000);
  if (!text) throw new Error("text_required");
  return {
    QuoteType: validType(QUOTE_TYPES, input.quoteType) || "quote",
    Title: clean(input.title, 200),
    Text: text,
    PageNumber: pageText(input.pageNumber),
    PageTo: pageText(input.pageTo),
    PersonalNote: clean(input.personalNote, 4000),
  };
}

async function nextOrder(
  kind: StudyKind,
  bookID: string,
  parentID: string | null = null,
): Promise<number> {
  if (kind === "entries") {
    const row = await db
      .select({ m: max(bookContentEntries.SortOrder) })
      .from(bookContentEntries)
      .where(
        and(
          eq(bookContentEntries.BookID, bookID),
          parentID
            ? eq(bookContentEntries.ParentEntryID, parentID)
            : isNull(bookContentEntries.ParentEntryID),
        ),
      )
      .then((r) => r[0]);
    return (row?.m ?? -1) + 1;
  }
  if (kind === "notes") {
    const row = await db
      .select({ m: max(bookNotes.SortOrder) })
      .from(bookNotes)
      .where(eq(bookNotes.BookID, bookID))
      .then((r) => r[0]);
    return (row?.m ?? -1) + 1;
  }
  if (kind === "characters") {
    const row = await db
      .select({ m: max(bookCharacters.SortOrder) })
      .from(bookCharacters)
      .where(eq(bookCharacters.BookID, bookID))
      .then((r) => r[0]);
    return (row?.m ?? -1) + 1;
  }
  const row = await db
    .select({ m: max(bookQuotes.SortOrder) })
    .from(bookQuotes)
    .where(eq(bookQuotes.BookID, bookID))
    .then((r) => r[0]);
  return (row?.m ?? -1) + 1;
}

async function assertEntryBelongs(bookID: string, entryID: string | null | undefined) {
  if (!entryID) return null;
  const row = await db
    .select({ id: bookContentEntries.BookContentEntryID })
    .from(bookContentEntries)
    .where(
      and(
        eq(bookContentEntries.BookContentEntryID, entryID),
        eq(bookContentEntries.BookID, bookID),
      ),
    )
    .limit(1)
    .then((r) => r[0]);
  if (!row) throw new Error("invalid_entry");
  return entryID;
}

/** Rejects a parent that is the node itself or one of its descendants. */
async function assertValidParent(
  bookID: string,
  entryID: string,
  parentID: string | null,
) {
  if (!parentID) return null;
  if (parentID === entryID) throw new Error("invalid_parent");
  await assertEntryBelongs(bookID, parentID);
  const rows = await db
    .select({
      id: bookContentEntries.BookContentEntryID,
      parent: bookContentEntries.ParentEntryID,
    })
    .from(bookContentEntries)
    .where(eq(bookContentEntries.BookID, bookID));
  const parentOf = new Map(rows.map((r) => [r.id, r.parent]));
  let cursor: string | null | undefined = parentID;
  const seen = new Set<string>();
  while (cursor) {
    if (cursor === entryID) throw new Error("invalid_parent");
    if (seen.has(cursor)) break;
    seen.add(cursor);
    cursor = parentOf.get(cursor) ?? null;
  }
  return parentID;
}

async function idsInBook(
  kind: StudyKind,
  bookID: string,
  ids: string[],
): Promise<Set<string>> {
  if (!ids.length) return new Set();
  let rows: Array<{ id: string }> = [];
  if (kind === "entries") {
    rows = await db
      .select({ id: bookContentEntries.BookContentEntryID })
      .from(bookContentEntries)
      .where(
        and(
          eq(bookContentEntries.BookID, bookID),
          inArray(bookContentEntries.BookContentEntryID, ids),
        ),
      );
  } else if (kind === "notes") {
    rows = await db
      .select({ id: bookNotes.BookNoteID })
      .from(bookNotes)
      .where(and(eq(bookNotes.BookID, bookID), inArray(bookNotes.BookNoteID, ids)));
  } else if (kind === "quotes") {
    rows = await db
      .select({ id: bookQuotes.BookQuoteID })
      .from(bookQuotes)
      .where(and(eq(bookQuotes.BookID, bookID), inArray(bookQuotes.BookQuoteID, ids)));
  } else {
    rows = await db
      .select({ id: bookCharacters.BookCharacterID })
      .from(bookCharacters)
      .where(
        and(
          eq(bookCharacters.BookID, bookID),
          inArray(bookCharacters.BookCharacterID, ids),
        ),
      );
  }
  return new Set(rows.map((r) => r.id));
}

/** Replaces the outgoing links of one study item; targets must belong to the same book. */
async function setLinks(params: {
  userID: string;
  bookID: string;
  sourceKind: StudyKind;
  sourceID: string;
  links: StudyLinkInput[];
}) {
  const { userID, bookID, sourceKind, sourceID, links } = params;
  const valid: StudyLinkInput[] = [];
  for (const kind of STUDY_KINDS) {
    const wanted = [
      ...new Set(links.filter((l) => l.kind === kind).map((l) => l.id)),
    ].filter((id) => !(kind === sourceKind && id === sourceID));
    const found = await idsInBook(kind, bookID, wanted);
    for (const id of wanted) if (found.has(id)) valid.push({ kind, id });
  }
  await db
    .delete(bookStudyLinks)
    .where(
      and(
        eq(bookStudyLinks.BookID, bookID),
        eq(bookStudyLinks.SourceKind, sourceKind),
        eq(bookStudyLinks.SourceID, sourceID),
      ),
    );
  if (!valid.length) return;
  const now = new Date().toISOString();
  await db.insert(bookStudyLinks).values(
    valid.map((l) => ({
      BookStudyLinkID: randomUUID(),
      BookID: bookID,
      SourceKind: sourceKind,
      SourceID: sourceID,
      TargetKind: l.kind,
      TargetID: l.id,
      CreatedBy: userID,
      CreatedDateTime: now,
      ModifiedBy: userID,
      ModifiedDateTime: now,
    })),
  );
}

async function removeLinksOf(bookID: string, kind: StudyKind, id: string) {
  await db
    .delete(bookStudyLinks)
    .where(
      and(
        eq(bookStudyLinks.BookID, bookID),
        or(
          and(eq(bookStudyLinks.SourceKind, kind), eq(bookStudyLinks.SourceID, id)),
          and(eq(bookStudyLinks.TargetKind, kind), eq(bookStudyLinks.TargetID, id)),
        ),
      ),
    );
}

async function insertItem(params: {
  userID: string;
  bookID: string;
  kind: StudyKind;
  input: StudyItemInput;
}): Promise<string> {
  const { userID, bookID, kind, input } = params;
  const now = new Date().toISOString();
  const audit = {
    CreatedBy: userID,
    CreatedDateTime: now,
    ModifiedBy: userID,
    ModifiedDateTime: now,
  };
  const id = randomUUID();

  if (kind === "entries") {
    const values = entryValues(input);
    const parentID = await assertEntryBelongs(bookID, input.parentID ?? null);
    await db.insert(bookContentEntries).values({
      BookContentEntryID: id,
      BookID: bookID,
      ParentEntryID: parentID,
      ...values,
      SortOrder: await nextOrder(kind, bookID, parentID),
      ...audit,
    });
  } else if (kind === "notes") {
    const values = noteValues(input);
    const entryID = await assertEntryBelongs(bookID, input.entryID ?? null);
    await db.insert(bookNotes).values({
      BookNoteID: id,
      BookID: bookID,
      BookContentEntryID: entryID,
      ...values,
      SortOrder: await nextOrder(kind, bookID),
      ...audit,
    });
  } else if (kind === "characters") {
    await db.insert(bookCharacters).values({
      BookCharacterID: id,
      BookID: bookID,
      ...characterValues(input),
      SortOrder: await nextOrder(kind, bookID),
      ...audit,
    });
  } else {
    const values = quoteValues(input);
    const entryID = await assertEntryBelongs(bookID, input.entryID ?? null);
    await db.insert(bookQuotes).values({
      BookQuoteID: id,
      BookID: bookID,
      BookContentEntryID: entryID,
      ...values,
      SortOrder: await nextOrder(kind, bookID),
      ...audit,
    });
  }
  if (input.links) {
    await setLinks({ userID, bookID, sourceKind: kind, sourceID: id, links: input.links });
  }
  return id;
}

export async function createStudyItem(params: {
  userID: string;
  bookID: string;
  kind: StudyKind;
  input: StudyItemInput;
}): Promise<string> {
  await assertOwner(params.userID, params.bookID);
  return insertItem(params);
}

export async function updateStudyItem(params: {
  userID: string;
  bookID: string;
  kind: StudyKind;
  itemID: string;
  input: StudyItemInput;
}): Promise<void> {
  const { userID, bookID, kind, itemID, input } = params;
  await assertOwner(userID, bookID);
  const audit = {
    ModifiedBy: userID,
    ModifiedDateTime: new Date().toISOString(),
  };
  let found = false;

  if (kind === "entries") {
    const values = entryValues(input);
    const parentPatch =
      input.parentID !== undefined
        ? {
            ParentEntryID: await assertValidParent(
              bookID,
              itemID,
              input.parentID ?? null,
            ),
          }
        : {};
    const res = await db
      .update(bookContentEntries)
      .set({ ...values, ...parentPatch, ...audit })
      .where(
        and(
          eq(bookContentEntries.BookContentEntryID, itemID),
          eq(bookContentEntries.BookID, bookID),
        ),
      )
      .returning({ id: bookContentEntries.BookContentEntryID });
    found = res.length > 0;
  } else if (kind === "notes") {
    const values = noteValues(input);
    const entryID = await assertEntryBelongs(bookID, input.entryID ?? null);
    const res = await db
      .update(bookNotes)
      .set({ ...values, BookContentEntryID: entryID, ...audit })
      .where(and(eq(bookNotes.BookNoteID, itemID), eq(bookNotes.BookID, bookID)))
      .returning({ id: bookNotes.BookNoteID });
    found = res.length > 0;
  } else if (kind === "characters") {
    const res = await db
      .update(bookCharacters)
      .set({ ...characterValues(input), ...audit })
      .where(
        and(
          eq(bookCharacters.BookCharacterID, itemID),
          eq(bookCharacters.BookID, bookID),
        ),
      )
      .returning({ id: bookCharacters.BookCharacterID });
    found = res.length > 0;
  } else {
    const values = quoteValues(input);
    const entryID = await assertEntryBelongs(bookID, input.entryID ?? null);
    const res = await db
      .update(bookQuotes)
      .set({ ...values, BookContentEntryID: entryID, ...audit })
      .where(and(eq(bookQuotes.BookQuoteID, itemID), eq(bookQuotes.BookID, bookID)))
      .returning({ id: bookQuotes.BookQuoteID });
    found = res.length > 0;
  }
  if (!found) throw new Error("not_found");
  if (input.links) {
    await setLinks({ userID, bookID, sourceKind: kind, sourceID: itemID, links: input.links });
  }
}

/**
 * Safe delete: a removed structure node hands its children to its own parent and
 * detaches (not deletes) its notes/quotes; links to any removed item are dropped.
 */
export async function deleteStudyItem(params: {
  userID: string;
  bookID: string;
  kind: StudyKind;
  itemID: string;
}): Promise<void> {
  const { userID, bookID, kind, itemID } = params;
  await assertOwner(userID, bookID);

  if (kind === "entries") {
    const node = await db
      .select({ parent: bookContentEntries.ParentEntryID })
      .from(bookContentEntries)
      .where(
        and(
          eq(bookContentEntries.BookContentEntryID, itemID),
          eq(bookContentEntries.BookID, bookID),
        ),
      )
      .limit(1)
      .then((r) => r[0]);
    if (!node) return;
    await db
      .update(bookContentEntries)
      .set({ ParentEntryID: node.parent ?? null })
      .where(
        and(
          eq(bookContentEntries.BookID, bookID),
          eq(bookContentEntries.ParentEntryID, itemID),
        ),
      );
    await db
      .update(bookNotes)
      .set({ BookContentEntryID: null })
      .where(
        and(eq(bookNotes.BookID, bookID), eq(bookNotes.BookContentEntryID, itemID)),
      );
    await db
      .update(bookQuotes)
      .set({ BookContentEntryID: null })
      .where(
        and(eq(bookQuotes.BookID, bookID), eq(bookQuotes.BookContentEntryID, itemID)),
      );
    await removeLinksOf(bookID, kind, itemID);
    await db
      .delete(bookContentEntries)
      .where(
        and(
          eq(bookContentEntries.BookContentEntryID, itemID),
          eq(bookContentEntries.BookID, bookID),
        ),
      );
    return;
  }
  await removeLinksOf(bookID, kind, itemID);
  if (kind === "notes") {
    await db
      .delete(bookNotes)
      .where(and(eq(bookNotes.BookNoteID, itemID), eq(bookNotes.BookID, bookID)));
    return;
  }
  if (kind === "characters") {
    await db
      .delete(bookCharacters)
      .where(
        and(
          eq(bookCharacters.BookCharacterID, itemID),
          eq(bookCharacters.BookID, bookID),
        ),
      );
    return;
  }
  await db
    .delete(bookQuotes)
    .where(and(eq(bookQuotes.BookQuoteID, itemID), eq(bookQuotes.BookID, bookID)));
}

export async function reorderStudyItems(params: {
  userID: string;
  bookID: string;
  kind: StudyKind;
  orderedIDs: string[];
}): Promise<void> {
  const { userID, bookID, kind, orderedIDs } = params;
  await assertOwner(userID, bookID);
  for (let i = 0; i < orderedIDs.length; i += 1) {
    const id = orderedIDs[i]!;
    if (kind === "entries") {
      await db
        .update(bookContentEntries)
        .set({ SortOrder: i })
        .where(
          and(
            eq(bookContentEntries.BookContentEntryID, id),
            eq(bookContentEntries.BookID, bookID),
          ),
        );
    } else if (kind === "notes") {
      await db
        .update(bookNotes)
        .set({ SortOrder: i })
        .where(and(eq(bookNotes.BookNoteID, id), eq(bookNotes.BookID, bookID)));
    } else if (kind === "characters") {
      await db
        .update(bookCharacters)
        .set({ SortOrder: i })
        .where(
          and(
            eq(bookCharacters.BookCharacterID, id),
            eq(bookCharacters.BookID, bookID),
          ),
        );
    } else {
      await db
        .update(bookQuotes)
        .set({ SortOrder: i })
        .where(and(eq(bookQuotes.BookQuoteID, id), eq(bookQuotes.BookID, bookID)));
    }
  }
}

export type StudyCaptureInput = {
  /** "book" = whole book, "node" = existing node, "new" = create a part/chapter first. */
  scope: "book" | "node" | "new";
  entryID?: string | null;
  newNode?: {
    title?: string;
    entryType?: string;
    chapterNumber?: string;
    pageFrom?: string;
    pageTo?: string;
    summary?: string;
  };
  pageFrom?: string;
  pageTo?: string;
  about?: { title?: string; entryType?: string; summary?: string };
  note?: {
    family: "notes" | "quotes";
    type?: string;
    title?: string;
    text?: string;
    description?: string;
  };
  elementIDs?: string[];
};

/**
 * Quick capture while reading: scope → (optional) new topic/idea node → note or quote
 * → element links, in one request. Returns the IDs that were created.
 */
export async function captureStudy(params: {
  userID: string;
  bookID: string;
  input: StudyCaptureInput;
}): Promise<{ entryIDs: string[]; noteID: string | null; quoteID: string | null }> {
  const { userID, bookID, input } = params;
  await assertOwner(userID, bookID);
  const created: string[] = [];
  let anchor: string | null =
    input.scope === "book" ? null : await assertEntryBelongs(bookID, input.entryID ?? null);

  if (input.scope === "new") {
    const n = input.newNode ?? {};
    const id = await insertItem({
      userID,
      bookID,
      kind: "entries",
      input: {
        title: n.title,
        entryType: n.entryType || "chapter",
        chapterNumber: n.chapterNumber,
        pageFrom: n.pageFrom,
        pageTo: n.pageTo,
        summary: n.summary,
        parentID: anchor,
      },
    });
    created.push(id);
    anchor = id;
  }

  if (input.about && clean(input.about.title, 200)) {
    const id = await insertItem({
      userID,
      bookID,
      kind: "entries",
      input: {
        title: input.about.title,
        entryType: input.about.entryType || "topic",
        summary: input.about.summary,
        pageFrom: input.pageFrom,
        pageTo: input.pageTo,
        parentID: anchor,
      },
    });
    created.push(id);
    anchor = id;
  }

  const elementLinks: StudyLinkInput[] = (input.elementIDs ?? []).map((id) => ({
    kind: "characters",
    id,
  }));
  let noteID: string | null = null;
  let quoteID: string | null = null;
  const note = input.note;
  if (note && (clean(note.text, 8000) || clean(note.title, 200))) {
    if (note.family === "quotes") {
      quoteID = await insertItem({
        userID,
        bookID,
        kind: "quotes",
        input: {
          quoteType: note.type,
          title: note.title,
          text: note.text,
          personalNote: note.description,
          pageNumber: input.pageFrom,
          pageTo: input.pageTo,
          entryID: anchor,
          links: elementLinks,
        },
      });
    } else {
      noteID = await insertItem({
        userID,
        bookID,
        kind: "notes",
        input: {
          noteType: note.type,
          title: note.title,
          body: note.text,
          description: note.description,
          pageFrom: input.pageFrom,
          pageTo: input.pageTo,
          entryID: anchor,
          links: elementLinks,
        },
      });
    }
  } else if (anchor && elementLinks.length) {
    for (const link of elementLinks) {
      const existing = await db
        .select({ id: bookStudyLinks.BookStudyLinkID })
        .from(bookStudyLinks)
        .where(
          and(
            eq(bookStudyLinks.BookID, bookID),
            eq(bookStudyLinks.SourceKind, "characters"),
            eq(bookStudyLinks.SourceID, link.id),
            eq(bookStudyLinks.TargetKind, "entries"),
            eq(bookStudyLinks.TargetID, anchor),
          ),
        )
        .limit(1);
      if (existing.length) continue;
      const valid = await idsInBook("characters", bookID, [link.id]);
      if (!valid.size) continue;
      const now = new Date().toISOString();
      await db.insert(bookStudyLinks).values({
        BookStudyLinkID: randomUUID(),
        BookID: bookID,
        SourceKind: "characters",
        SourceID: link.id,
        TargetKind: "entries",
        TargetID: anchor,
        CreatedBy: userID,
        CreatedDateTime: now,
        ModifiedBy: userID,
        ModifiedDateTime: now,
      });
    }
  }
  if (!created.length && !noteID && !quoteID && !(anchor && elementLinks.length)) {
    throw new Error("body_required");
  }
  return { entryIDs: created, noteID, quoteID };
}
