import { randomUUID } from "node:crypto";
import { and, asc, eq, max } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookCharacters,
  bookContentEntries,
  bookNotes,
  bookQuotes,
} from "@/lib/db/schema";
import { isCountryCode } from "@/lib/catalogs/countries";
import { getOwnedBookForUser } from "@/lib/books";

export const CONTENT_ENTRY_TYPES = [
  "chapter",
  "story",
  "topic",
  "act",
  "path",
  "other",
] as const;

export const NOTE_TYPES = [
  "idea",
  "argument",
  "tip",
  "question",
  "critique",
  "impression",
  "info",
  "other",
] as const;

export const CHARACTER_ROLES = ["main", "secondary", "supporting"] as const;
export const CHARACTER_GENDERS = ["female", "male", "other"] as const;

export type StudyKind = "entries" | "notes" | "quotes" | "characters";

export type BookCharacterView = {
  BookCharacterID: string;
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
  Title: string;
  EntryType: string;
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
  SortOrder: number;
  CreatedDateTime: string;
};

export type BookQuoteView = {
  BookQuoteID: string;
  Text: string;
  PageNumber: string;
  PersonalNote: string;
  SortOrder: number;
  CreatedDateTime: string;
};

export type BookStudyView = {
  entries: ContentEntryView[];
  notes: BookNoteView[];
  quotes: BookQuoteView[];
  characters: BookCharacterView[];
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

export async function getBookStudy(
  userID: string,
  bookID: string,
): Promise<BookStudyView> {
  await assertOwner(userID, bookID);
  const [entries, notes, quotes] = await Promise.all([
    db
      .select({
        BookContentEntryID: bookContentEntries.BookContentEntryID,
        Title: bookContentEntries.Title,
        EntryType: bookContentEntries.EntryType,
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
        SortOrder: bookNotes.SortOrder,
        CreatedDateTime: bookNotes.CreatedDateTime,
      })
      .from(bookNotes)
      .where(eq(bookNotes.BookID, bookID))
      .orderBy(asc(bookNotes.SortOrder), asc(bookNotes.CreatedDateTime)),
    db
      .select({
        BookQuoteID: bookQuotes.BookQuoteID,
        Text: bookQuotes.Text,
        PageNumber: bookQuotes.PageNumber,
        PersonalNote: bookQuotes.PersonalNote,
        SortOrder: bookQuotes.SortOrder,
        CreatedDateTime: bookQuotes.CreatedDateTime,
      })
      .from(bookQuotes)
      .where(eq(bookQuotes.BookID, bookID))
      .orderBy(asc(bookQuotes.SortOrder), asc(bookQuotes.CreatedDateTime)),
  ]);
  const characters = await db
    .select({
      BookCharacterID: bookCharacters.BookCharacterID,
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
    .orderBy(asc(bookCharacters.SortOrder), asc(bookCharacters.CreatedDateTime));
  return { entries, notes, quotes, characters };
}

export type StudyItemInput = {
  title?: string;
  entryType?: string;
  summary?: string;
  notes?: string;
  body?: string;
  noteType?: string;
  entryID?: string | null;
  text?: string;
  pageNumber?: string;
  personalNote?: string;
  name?: string;
  alternateName?: string;
  gender?: string;
  age?: string;
  nationality?: string;
  residence?: string;
  occupation?: string;
  role?: string;
};

function characterValues(input: StudyItemInput) {
  const name = clean(input.name, 120);
  if (!name) throw new Error("title_required");
  const nationality = (input.nationality ?? "").trim();
  return {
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

async function nextOrder(kind: StudyKind, bookID: string): Promise<number> {
  if (kind === "entries") {
    const row = await db
      .select({ m: max(bookContentEntries.SortOrder) })
      .from(bookContentEntries)
      .where(eq(bookContentEntries.BookID, bookID))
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

async function assertEntryBelongs(bookID: string, entryID: string | null) {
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

export async function createStudyItem(params: {
  userID: string;
  bookID: string;
  kind: StudyKind;
  input: StudyItemInput;
}): Promise<void> {
  const { userID, bookID, kind, input } = params;
  await assertOwner(userID, bookID);
  const now = new Date().toISOString();
  const order = await nextOrder(kind, bookID);
  const audit = {
    CreatedBy: userID,
    CreatedDateTime: now,
    ModifiedBy: userID,
    ModifiedDateTime: now,
  };

  if (kind === "entries") {
    const title = clean(input.title, 200);
    if (!title) throw new Error("title_required");
    await db.insert(bookContentEntries).values({
      BookContentEntryID: randomUUID(),
      BookID: bookID,
      Title: title,
      EntryType: validType(CONTENT_ENTRY_TYPES, input.entryType),
      Summary: clean(input.summary, 8000),
      Notes: clean(input.notes, 8000),
      SortOrder: order,
      ...audit,
    });
    return;
  }

  if (kind === "notes") {
    const body = clean(input.body, 8000);
    const title = clean(input.title, 200);
    if (!body && !title) throw new Error("body_required");
    const entryID = await assertEntryBelongs(bookID, input.entryID ?? null);
    await db.insert(bookNotes).values({
      BookNoteID: randomUUID(),
      BookID: bookID,
      BookContentEntryID: entryID,
      Title: title,
      Body: body,
      NoteType: validType(NOTE_TYPES, input.noteType),
      SortOrder: order,
      ...audit,
    });
    return;
  }

  if (kind === "characters") {
    await db.insert(bookCharacters).values({
      BookCharacterID: randomUUID(),
      BookID: bookID,
      ...characterValues(input),
      SortOrder: order,
      ...audit,
    });
    return;
  }

  const text = clean(input.text, 8000);
  if (!text) throw new Error("text_required");
  await db.insert(bookQuotes).values({
    BookQuoteID: randomUUID(),
    BookID: bookID,
    Text: text,
    PageNumber: clean(input.pageNumber, 20),
    PersonalNote: clean(input.personalNote, 4000),
    SortOrder: order,
    ...audit,
  });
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

  if (kind === "entries") {
    const title = clean(input.title, 200);
    if (!title) throw new Error("title_required");
    const res = await db
      .update(bookContentEntries)
      .set({
        Title: title,
        EntryType: validType(CONTENT_ENTRY_TYPES, input.entryType),
        Summary: clean(input.summary, 8000),
        Notes: clean(input.notes, 8000),
        ...audit,
      })
      .where(
        and(
          eq(bookContentEntries.BookContentEntryID, itemID),
          eq(bookContentEntries.BookID, bookID),
        ),
      )
      .returning({ id: bookContentEntries.BookContentEntryID });
    if (!res.length) throw new Error("not_found");
    return;
  }

  if (kind === "notes") {
    const body = clean(input.body, 8000);
    const title = clean(input.title, 200);
    if (!body && !title) throw new Error("body_required");
    const entryID = await assertEntryBelongs(bookID, input.entryID ?? null);
    const res = await db
      .update(bookNotes)
      .set({
        BookContentEntryID: entryID,
        Title: title,
        Body: body,
        NoteType: validType(NOTE_TYPES, input.noteType),
        ...audit,
      })
      .where(and(eq(bookNotes.BookNoteID, itemID), eq(bookNotes.BookID, bookID)))
      .returning({ id: bookNotes.BookNoteID });
    if (!res.length) throw new Error("not_found");
    return;
  }

  if (kind === "characters") {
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
    if (!res.length) throw new Error("not_found");
    return;
  }

  const text = clean(input.text, 8000);
  if (!text) throw new Error("text_required");
  const res = await db
    .update(bookQuotes)
    .set({
      Text: text,
      PageNumber: clean(input.pageNumber, 20),
      PersonalNote: clean(input.personalNote, 4000),
      ...audit,
    })
    .where(and(eq(bookQuotes.BookQuoteID, itemID), eq(bookQuotes.BookID, bookID)))
    .returning({ id: bookQuotes.BookQuoteID });
  if (!res.length) throw new Error("not_found");
}

export async function deleteStudyItem(params: {
  userID: string;
  bookID: string;
  kind: StudyKind;
  itemID: string;
}): Promise<void> {
  const { userID, bookID, kind, itemID } = params;
  await assertOwner(userID, bookID);

  if (kind === "entries") {
    await db
      .update(bookNotes)
      .set({ BookContentEntryID: null })
      .where(
        and(
          eq(bookNotes.BookID, bookID),
          eq(bookNotes.BookContentEntryID, itemID),
        ),
      );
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
