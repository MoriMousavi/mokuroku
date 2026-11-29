import { randomUUID } from "node:crypto";
import { and, asc, eq, ilike, or } from "drizzle-orm";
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
import {
  primaryPersonRole,
  rolesFromPerson,
  serializePersonRoles,
} from "@/lib/catalogs/person-roles";
import {
  DEFAULT_NATIONALITY,
  isCountryCode,
} from "@/lib/catalogs/countries";
import {
  birthYearsCompatible,
  isValidGregorianYear,
  isValidJalaliYear,
} from "@/lib/dates/jalali";
import { workIdentityKey } from "@/lib/work-identity";

export function isPersonKind(value: string): value is PersonKind {
  return (PERSON_KINDS as readonly string[]).includes(value);
}

/**
 * Normalize person names for matching (Persian + Latin).
 * Collapses whitespace, strips ZWNJ/ZWJ, unifies Arabic Yeh/Kaf variants.
 */
export function normalizePersonNameKey(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/[\u200C\u200D\uFEFF\u00A0]/g, "")
    .replace(/\u0640/g, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("fa");
}

function personNameKeys(person: {
  Name?: string | null;
  NameFa?: string | null;
  NameEn?: string | null;
  NameOriginal?: string | null;
}): string[] {
  const keys = new Set<string>();
  for (const n of [
    person.Name,
    person.NameFa,
    person.NameEn,
    person.NameOriginal,
  ]) {
    const key = normalizePersonNameKey(n ?? "");
    if (key) keys.add(key);
  }
  return [...keys];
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
  const queryRaw = opts?.query?.trim() ?? "";
  if (queryRaw) {
    const pattern = `%${queryRaw}%`;
    clauses.push(
      or(
        ilike(people.Name, pattern),
        ilike(people.NameFa, pattern),
        ilike(people.NameEn, pattern),
        ilike(people.NameOriginal, pattern),
        ilike(people.Residence, pattern),
      )!,
    );
  }

  await dedupePeopleForOwner(ownerUserID);

  let rows = await db
    .select()
    .from(people)
    .where(and(...clauses))
    .orderBy(asc(people.Name));

  if (opts?.kind) {
    rows = rows.filter((row) => {
      const roles = rolesFromPerson(row);
      return roles.includes(opts.kind!) || row.PersonKind === opts.kind;
    });
  }

  if (rows.length === 0) return [];

  const ownerLibs = eq(libraries.OwnerUserID, ownerUserID);
  const activeBook = and(eq(books.IsActive, true), eq(libraries.IsActive, true));

  const linked = await db
    .select({
      PersonID: bookPeople.PersonID,
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      ISBN: books.ISBN,
    })
    .from(bookPeople)
    .innerJoin(books, eq(books.BookID, bookPeople.BookID))
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(and(activeBook, ownerLibs));

  const textMatched = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      Translator: books.Translator,
      ISBN: books.ISBN,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(and(activeBook, ownerLibs));

  const counts = new Map<string, Set<string>>();
  for (const row of rows) counts.set(row.PersonID, new Set());

  function addWork(
    personID: string,
    book: { Title: string; Author: string; ISBN: string | null },
  ) {
    counts.get(personID)?.add(
      workIdentityKey({
        title: book.Title,
        author: book.Author,
        isbn: book.ISBN,
      }),
    );
  }

  for (const link of linked) {
    addWork(link.PersonID, link);
  }

  const nameIndex = new Map<string, string>();
  for (const r of rows) {
    for (const key of personNameKeys(r)) {
      if (!nameIndex.has(key)) nameIndex.set(key, r.PersonID);
    }
  }
  for (const book of textMatched) {
    for (const name of [book.Author, book.Translator]) {
      const id = nameIndex.get(normalizePersonNameKey(name ?? ""));
      if (id) addWork(id, book);
    }
  }

  return rows.map((r) => ({
    ...r,
    PhotoPath: r.PhotoPath ?? null,
    BookCount: counts.get(r.PersonID)?.size ?? 0,
  }));
}

function resolvePersonNames(input: {
  name?: string;
  nameFa?: string;
  nameEn?: string;
  nameOriginal?: string;
}) {
  const nameFa = (input.nameFa ?? input.name ?? "").trim();
  const nameEn = (input.nameEn ?? "").trim();
  const nameOriginal = (input.nameOriginal ?? "").trim();
  const name = nameFa || nameEn || nameOriginal;
  return {
    name,
    nameFa: nameFa || name,
    nameEn,
    nameOriginal,
  };
}

export async function createPerson(params: {
  ownerUserID: string;
  name: string;
  nameFa?: string;
  nameEn?: string;
  nameOriginal?: string;
  personKind?: PersonKind;
  roles?: string[];
  nationality?: string;
  birthYearGregorian?: number | null;
  birthYearJalali?: number | null;
  residence?: string;
  notes?: string;
  photoPath?: string | null;
  userRating?: number | null;
}): Promise<Person> {
  const names = resolvePersonNames(params);
  if (!names.name) throw new Error("name_required");

  const roles =
    params.roles && params.roles.length > 0
      ? params.roles
      : params.personKind
        ? [params.personKind]
        : ["author"];
  const personKind = primaryPersonRole(roles);
  const nationality = isCountryCode(params.nationality)
    ? params.nationality!
    : DEFAULT_NATIONALITY;
  const gy = params.birthYearGregorian ?? null;
  const jy = params.birthYearJalali ?? null;
  if (gy != null && !isValidGregorianYear(gy)) {
    throw new Error("invalid_birth_year");
  }
  if (jy != null && !isValidJalaliYear(jy)) {
    throw new Error("invalid_birth_year");
  }
  if (!birthYearsCompatible(gy, jy)) {
    throw new Error("birth_years_mismatch");
  }

  const now = new Date().toISOString();
  const row: Person = {
    PersonID: randomUUID(),
    OwnerUserID: params.ownerUserID,
    Name: names.name,
    NameFa: names.nameFa,
    NameEn: names.nameEn,
    NameOriginal: names.nameOriginal,
    PersonKind: personKind,
    Roles: serializePersonRoles(roles),
    Nationality: nationality,
    BirthYearGregorian: gy,
    BirthYearJalali: jy,
    Residence: (params.residence ?? "").trim(),
    Notes: (params.notes ?? "").trim(),
    PhotoPath: params.photoPath ?? null,
    UserRating: params.userRating ?? null,
    IsActive: true,
    CreatedBy: params.ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  };
  await db.insert(people).values(row);
  return row;
}

async function findPersonByNormalizedName(
  ownerUserID: string,
  name: string,
): Promise<Person | null> {
  const needle = normalizePersonNameKey(name);
  if (!needle) return null;

  const rows = await db
    .select()
    .from(people)
    .where(
      and(eq(people.OwnerUserID, ownerUserID), eq(people.IsActive, true)),
    )
    .orderBy(asc(people.CreatedDateTime));

  for (const row of rows) {
    if (personNameKeys(row).includes(needle)) return row;
  }
  return null;
}

/**
 * Merge active people that share the same normalized name.
 * Keeps the oldest row, re-links BookPeople, soft-deletes duplicates.
 */
export async function dedupePeopleForOwner(
  ownerUserID: string,
): Promise<number> {
  const rows = await db
    .select()
    .from(people)
    .where(
      and(eq(people.OwnerUserID, ownerUserID), eq(people.IsActive, true)),
    )
    .orderBy(asc(people.CreatedDateTime));

  const groups = new Map<string, Person[]>();
  for (const row of rows) {
    const keys = personNameKeys(row);
    // Prefer primary Name key; fall back to first available.
    const primary =
      normalizePersonNameKey(row.Name) ||
      keys[0] ||
      "";
    if (!primary) continue;
    const list = groups.get(primary) ?? [];
    list.push(row);
    groups.set(primary, list);
  }

  let merged = 0;
  const now = new Date().toISOString();

  for (const [, group] of groups) {
    if (group.length < 2) continue;
    const keeper = group[0]!;
    const dupes = group.slice(1);

    for (const dupe of dupes) {
      const links = await db
        .select()
        .from(bookPeople)
        .where(eq(bookPeople.PersonID, dupe.PersonID));

      for (const link of links) {
        const already = await db
          .select({ BookPersonID: bookPeople.BookPersonID })
          .from(bookPeople)
          .where(
            and(
              eq(bookPeople.BookID, link.BookID),
              eq(bookPeople.PersonID, keeper.PersonID),
              eq(bookPeople.Role, link.Role),
            ),
          )
          .limit(1)
          .then((r) => r[0]);

        if (already) {
          await db
            .delete(bookPeople)
            .where(eq(bookPeople.BookPersonID, link.BookPersonID));
        } else {
          await db
            .update(bookPeople)
            .set({ PersonID: keeper.PersonID })
            .where(eq(bookPeople.BookPersonID, link.BookPersonID));
        }
      }

      // Absorb missing multilingual fields into keeper.
      const patch: Partial<Person> = {};
      if (!keeper.NameFa && dupe.NameFa) patch.NameFa = dupe.NameFa;
      if (!keeper.NameEn && dupe.NameEn) patch.NameEn = dupe.NameEn;
      if (!keeper.NameOriginal && dupe.NameOriginal) {
        patch.NameOriginal = dupe.NameOriginal;
      }
      if (!keeper.PhotoPath && dupe.PhotoPath) patch.PhotoPath = dupe.PhotoPath;
      if (Object.keys(patch).length > 0) {
        await db
          .update(people)
          .set({
            ...patch,
            ModifiedBy: ownerUserID,
            ModifiedDateTime: now,
          })
          .where(eq(people.PersonID, keeper.PersonID));
        Object.assign(keeper, patch);
      }

      await db
        .update(people)
        .set({
          IsActive: false,
          ModifiedBy: ownerUserID,
          ModifiedDateTime: now,
        })
        .where(eq(people.PersonID, dupe.PersonID));
      merged += 1;
    }
  }

  return merged;
}

/** Find by normalized name (any script field) for owner, or create. */
export async function ensurePersonByName(params: {
  ownerUserID: string;
  name: string;
  personKind?: PersonKind;
}): Promise<Person> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");

  const existing = await findPersonByNormalizedName(params.ownerUserID, name);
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
  nameFa?: string;
  nameEn?: string;
  nameOriginal?: string;
  personKind?: PersonKind;
  roles?: string[];
  nationality?: string;
  birthYearGregorian?: number | null;
  birthYearJalali?: number | null;
  residence?: string;
  notes?: string;
  photoPath?: string | null;
  userRating?: number | null;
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

  const names = resolvePersonNames({
    name:
      params.name !== undefined
        ? params.name
        : params.nameFa !== undefined ||
            params.nameEn !== undefined ||
            params.nameOriginal !== undefined
          ? undefined
          : existing.Name,
    nameFa:
      params.nameFa !== undefined
        ? params.nameFa
        : params.name !== undefined
          ? params.name
          : existing.NameFa || existing.Name,
    nameEn:
      params.nameEn !== undefined ? params.nameEn : existing.NameEn,
    nameOriginal:
      params.nameOriginal !== undefined
        ? params.nameOriginal
        : existing.NameOriginal,
  });
  if (!names.name) throw new Error("name_required");

  let rolesJson = existing.Roles;
  let personKind = existing.PersonKind as PersonKind;
  if (params.roles !== undefined) {
    const roles =
      params.roles.length > 0
        ? params.roles
        : params.personKind
          ? [params.personKind]
          : rolesFromPerson(existing);
    personKind = primaryPersonRole(roles);
    rolesJson = serializePersonRoles(roles);
  } else if (params.personKind !== undefined) {
    personKind = params.personKind;
    const current = rolesFromPerson(existing);
    const nextRoles = current.includes(params.personKind)
      ? [params.personKind, ...current.filter((r) => r !== params.personKind)]
      : [params.personKind, ...current];
    rolesJson = serializePersonRoles(nextRoles);
  }

  const nationality =
    params.nationality !== undefined
      ? isCountryCode(params.nationality)
        ? params.nationality
        : existing.Nationality || DEFAULT_NATIONALITY
      : existing.Nationality || DEFAULT_NATIONALITY;

  const gy =
    params.birthYearGregorian !== undefined
      ? params.birthYearGregorian
      : existing.BirthYearGregorian;
  const jy =
    params.birthYearJalali !== undefined
      ? params.birthYearJalali
      : existing.BirthYearJalali;
  if (gy != null && !isValidGregorianYear(gy)) {
    throw new Error("invalid_birth_year");
  }
  if (jy != null && !isValidJalaliYear(jy)) {
    throw new Error("invalid_birth_year");
  }
  if (!birthYearsCompatible(gy, jy)) {
    throw new Error("birth_years_mismatch");
  }

  const now = new Date().toISOString();
  const next = {
    Name: names.name,
    NameFa: names.nameFa,
    NameEn: names.nameEn,
    NameOriginal: names.nameOriginal,
    PersonKind: personKind,
    Roles: rolesJson,
    Nationality: nationality,
    BirthYearGregorian: gy,
    BirthYearJalali: jy,
    Residence:
      params.residence !== undefined
        ? params.residence.trim()
        : existing.Residence,
    Notes:
      params.notes !== undefined ? params.notes.trim() : existing.Notes,
    PhotoPath:
      params.photoPath !== undefined
        ? params.photoPath
        : existing.PhotoPath,
    UserRating:
      params.userRating !== undefined
        ? params.userRating
        : existing.UserRating,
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
  sortOrder?: number;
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
  if (existing) {
    if (params.sortOrder !== undefined) {
      await db
        .update(bookPeople)
        .set({ SortOrder: params.sortOrder })
        .where(eq(bookPeople.BookPersonID, existing.BookPersonID));
    }
    return;
  }

  const now = new Date().toISOString();
  await db.insert(bookPeople).values({
    BookPersonID: randomUUID(),
    BookID: params.bookID,
    PersonID: params.personID,
    Role: role,
    SortOrder: params.sortOrder ?? 0,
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

  const ownerLibs = eq(libraries.OwnerUserID, ownerUserID);
  const activeBook = and(eq(books.IsActive, true), eq(libraries.IsActive, true));
  const personKeys = new Set(personNameKeys(person));

  const linked = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      ISBN: books.ISBN,
    })
    .from(bookPeople)
    .innerJoin(books, eq(books.BookID, bookPeople.BookID))
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(and(eq(bookPeople.PersonID, personID), activeBook, ownerLibs))
    .orderBy(asc(books.Title));

  const catalog = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      Translator: books.Translator,
      ISBN: books.ISBN,
    })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(and(activeBook, ownerLibs))
    .orderBy(asc(books.Title));

  const matched = catalog.filter((row) => {
    const authorKey = normalizePersonNameKey(row.Author ?? "");
    const translatorKey = normalizePersonNameKey(row.Translator ?? "");
    return (
      (authorKey && personKeys.has(authorKey)) ||
      (translatorKey && personKeys.has(translatorKey))
    );
  });

  const seen = new Set<string>();
  const out: PersonBookLink[] = [];
  for (const row of [...linked, ...matched]) {
    const key = workIdentityKey({
      title: row.Title,
      author: row.Author,
      isbn: row.ISBN,
    });
    if (seen.has(key)) continue;
    seen.add(key);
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
  NameFa: string;
  NameEn: string;
  NameOriginal: string;
  PersonKind: string;
  PhotoPath: string | null;
  Notes: string;
  UserRating: number | null;
};

export async function listBookPeople(bookID: string): Promise<BookPersonView[]> {
  const rows = await db
    .select({
      BookPersonID: bookPeople.BookPersonID,
      Role: bookPeople.Role,
      PersonID: people.PersonID,
      Name: people.Name,
      NameFa: people.NameFa,
      NameEn: people.NameEn,
      NameOriginal: people.NameOriginal,
      PersonKind: people.PersonKind,
      PhotoPath: people.PhotoPath,
      Notes: people.Notes,
      UserRating: people.UserRating,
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
    NameFa: r.NameFa ?? "",
    NameEn: r.NameEn ?? "",
    NameOriginal: r.NameOriginal ?? "",
    PersonKind: r.PersonKind,
    PhotoPath: r.PhotoPath ?? null,
    Notes: r.Notes ?? "",
    UserRating: r.UserRating ?? null,
  }));
}
