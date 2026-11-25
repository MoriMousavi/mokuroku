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

export async function listPeopleForUser(
  ownerUserID: string,
  opts?: { kind?: PersonKind; query?: string },
): Promise<Person[]> {
  const clauses = [
    eq(people.OwnerUserID, ownerUserID),
    eq(people.IsActive, true),
  ];
  if (opts?.kind) clauses.push(eq(people.PersonKind, opts.kind));
  if (opts?.query?.trim()) {
    clauses.push(like(people.Name, `%${opts.query.trim()}%`));
  }
  return db
    .select()
    .from(people)
    .where(and(...clauses))
    .orderBy(asc(people.Name));
}

export async function createPerson(params: {
  ownerUserID: string;
  name: string;
  personKind?: PersonKind;
  notes?: string;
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
    IsActive: true,
    CreatedBy: params.ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db.insert(people).values(row);
  return row;
}

export async function updatePerson(params: {
  ownerUserID: string;
  personID: string;
  name?: string;
  personKind?: PersonKind;
  notes?: string;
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
  const result = await db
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
  void result;
}

export async function linkPersonToBook(params: {
  actorUserID: string;
  bookID: string;
  personID: string;
  role?: BookPersonRole;
}): Promise<void> {
  const now = new Date().toISOString();
  await db.insert(bookPeople).values({
    BookPersonID: randomUUID(),
    BookID: params.bookID,
    PersonID: params.personID,
    Role: params.role ?? "author",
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

export async function listBookPeople(bookID: string) {
  return db
    .select({
      BookPersonID: bookPeople.BookPersonID,
      Role: bookPeople.Role,
      PersonID: people.PersonID,
      Name: people.Name,
      PersonKind: people.PersonKind,
    })
    .from(bookPeople)
    .innerJoin(people, eq(people.PersonID, bookPeople.PersonID))
    .where(and(eq(bookPeople.BookID, bookID), eq(people.IsActive, true)))
    .orderBy(asc(bookPeople.SortOrder), asc(people.Name));
}
