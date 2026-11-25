import { randomUUID } from "node:crypto";
import { and, asc, eq, like, or } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookPeople,
  books,
  libraries,
  people,
  PERSON_KINDS,
  type BookPersonRole,
  type Person,
  type PersonKind,
} from "@/lib/db/schema";

export function isPersonKind(value: string): value is PersonKind {
  return (PERSON_KINDS as readonly string[]).includes(value);
}

export type PersonDirectoryItem = Person & { BookCount: number };

export async function listPeopleForUser(
  ownerUserID: string,
  opts?: { kind?: PersonKind; query?: string },
): Promise<PersonDirectoryItem[]> {
  const clauses = [
    eq(people.OwnerUserID, ownerUserID),
    eq(people.IsActive, true),
  ];
  if (opts?.kind) clauses.push(eq(people.PersonKind, opts.kind));
  if (opts?.query?.trim()) {
    clauses.push(like(people.Name, `%${opts.query.trim()}%`));
  }

  const rows = await db
    .select()
    .from(people)
    .where(and(...clauses))
    .orderBy(asc(people.Name));

  if (rows.length === 0) return [];

  const ownerLibs = eq(libraries.OwnerUserID, ownerUserID);
  const activeBook = and(eq(books.IsActive, true), eq(libraries.IsActive, true));

  const linked = await db
    .select({
      PersonID: bookPeople.PersonID,
      BookID: books.BookID,
    })
    .from(bookPeople)
    .innerJoin(books, eq(books.BookID, bookPeople.BookID))
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(and(activeBook, ownerLibs));

  const textMatched = await db
    .select({
      BookID: books.BookID,
      Author: books.Author,
      Translator: books.Translator,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(and(activeBook, ownerLibs));

  const counts = new Map<string, Set<string>>();
  for (const row of rows) counts.set(row.PersonID, new Set());

  for (const link of linked) {
    counts.get(link.PersonID)?.add(link.BookID);
  }

  const byName = new Map(rows.map((r) => [r.Name.trim(), r.PersonID]));
  for (const book of textMatched) {
    for (const name of [book.Author, book.Translator]) {
      const id = byName.get((name ?? "").trim());
      if (id) counts.get(id)?.add(book.BookID);
    }
  }

  return rows.map((r) => ({
    ...r,
    PhotoPath: r.PhotoPath ?? null,
    BookCount: counts.get(r.PersonID)?.size ?? 0,
  }));
}

export async function createPerson(params: {
  ownerUserID: string;
  name: string;
  personKind?: PersonKind;
  notes?: string;
  photoPath?: string | null;
}): Promise<Person> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");
  const now = new Date().toISOString();
  const row: Person = {
    PersonID: randomUUID(),
    OwnerUserID: params.ownerUserID,
    Name: name,
    PersonKind: params.personKind ?? "author",
    Notes: (params.notes ?? "").trim(),
    PhotoPath: params.photoPath ?? null,
    IsActive: true,
    CreatedBy: params.ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db.insert(people).values(row);
  return row;
}

/** Find by exact trimmed name for owner, or create. */
export async function ensurePersonByName(params: {
  ownerUserID: string;
  name: string;
  personKind?: PersonKind;
}): Promise<Person> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");

  const existing = await db
    .select()
    .from(people)
    .where(
      and(
        eq(people.OwnerUserID, params.ownerUserID),
        eq(people.IsActive, true),
        eq(people.Name, name),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  if (existing) return existing;

  return createPerson({
    ownerUserID: params.ownerUserID,
    name,
    personKind: params.personKind ?? "author",
  });
}

export async function updatePerson(params: {
  ownerUserID: string;
  personID: string;
  name?: string;
  personKind?: PersonKind;
  notes?: string;
  photoPath?: string | null;
}): Promise<Person> {
  const existing = await db
    .select()
    .from(people)
    .where(
      and(
        eq(people.PersonID, params.personID),
        eq(people.OwnerUserID, params.ownerUserID),
        eq(people.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (!existing) throw new Error("not_found");

  const name =
    params.name !== undefined ? params.name.trim() : existing.Name;
  if (!name) throw new Error("name_required");
  const now = new Date().toISOString();
  const next = {
    Name: name,
    PersonKind: params.personKind ?? existing.PersonKind,
    Notes:
      params.notes !== undefined ? params.notes.trim() : existing.Notes,
    PhotoPath:
      params.photoPath !== undefined
        ? params.photoPath
        : existing.PhotoPath,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db
    .update(people)
    .set(next)
    .where(eq(people.PersonID, params.personID));
  return { ...existing, ...next };
}

export async function softDeletePerson(
  ownerUserID: string,
  personID: string,
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .update(people)
    .set({
      IsActive: false,
      ModifiedBy: ownerUserID,
      ModifiedDateTime: now,
    })
    .where(
      and(
        eq(people.PersonID, personID),
        eq(people.OwnerUserID, ownerUserID),
        eq(people.IsActive, true),
      ),
    );
}

export async function linkPersonToBook(params: {
  actorUserID: string;
  bookID: string;
  personID: string;
  role?: BookPersonRole;
}): Promise<void> {
  const role = params.role ?? "author";
  const existing = await db
    .select({ BookPersonID: bookPeople.BookPersonID })
    .from(bookPeople)
    .where(
      and(
        eq(bookPeople.BookID, params.bookID),
        eq(bookPeople.PersonID, params.personID),
        eq(bookPeople.Role, role),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (existing) return;

  const now = new Date().toISOString();
  await db.insert(bookPeople).values({
    BookPersonID: randomUUID(),
    BookID: params.bookID,
    PersonID: params.personID,
    Role: role,
    SortOrder: 0,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
  });
}

export type PersonBookLink = {
  BookID: string;
  Title: string;
  Author: string;
};

export async function getOwnedPerson(
  ownerUserID: string,
  personID: string,
): Promise<Person | null> {
  return db
    .select()
    .from(people)
    .where(
      and(
        eq(people.PersonID, personID),
        eq(people.OwnerUserID, ownerUserID),
        eq(people.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0] ?? null);
}

export async function listBooksForPerson(
  ownerUserID: string,
  personID: string,
): Promise<PersonBookLink[]> {
  const person = await getOwnedPerson(ownerUserID, personID);
  if (!person) throw new Error("not_found");

  const name = person.Name.trim();
  const ownerLibs = eq(libraries.OwnerUserID, ownerUserID);
  const activeBook = and(eq(books.IsActive, true), eq(libraries.IsActive, true));

  const linked = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
    })
    .from(bookPeople)
    .innerJoin(books, eq(books.BookID, bookPeople.BookID))
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(and(eq(bookPeople.PersonID, personID), activeBook, ownerLibs))
    .orderBy(asc(books.Title));

  const matched = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        activeBook,
        ownerLibs,
        or(eq(books.Author, name), eq(books.Translator, name)),
      ),
    )
    .orderBy(asc(books.Title));

  const seen = new Set<string>();
  const out: PersonBookLink[] = [];
  for (const row of [...linked, ...matched]) {
    if (seen.has(row.BookID)) continue;
    seen.add(row.BookID);
    out.push({
      BookID: row.BookID,
      Title: row.Title,
      Author: row.Author ?? "",
    });
  }
  return out;
}

export type BookPersonView = {
  BookPersonID: string;
  Role: string;
  PersonID: string;
  Name: string;
  PersonKind: string;
  PhotoPath: string | null;
  Notes: string;
};

export async function listBookPeople(bookID: string): Promise<BookPersonView[]> {
  const rows = await db
    .select({
      BookPersonID: bookPeople.BookPersonID,
      Role: bookPeople.Role,
      PersonID: people.PersonID,
      Name: people.Name,
      PersonKind: people.PersonKind,
      PhotoPath: people.PhotoPath,
      Notes: people.Notes,
    })
    .from(bookPeople)
    .innerJoin(people, eq(people.PersonID, bookPeople.PersonID))
    .where(and(eq(bookPeople.BookID, bookID), eq(people.IsActive, true)))
    .orderBy(asc(bookPeople.SortOrder), asc(people.Name));

  return rows.map((r) => ({
    BookPersonID: r.BookPersonID,
    Role: r.Role,
    PersonID: r.PersonID,
    Name: r.Name,
    PersonKind: r.PersonKind,
    PhotoPath: r.PhotoPath ?? null,
    Notes: r.Notes ?? "",
  }));
}
