import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookPeople,
  books,
  libraries,
  type BookPersonRole,
  type PersonKind,
} from "@/lib/db/schema";
import { ensurePersonByName, linkPersonToBook } from "@/lib/people";
import { ensureBookstoreByName } from "@/lib/bookstores";
import { ensurePublisherByName } from "@/lib/publishers";

/** Split free-text credit fields ("A، B" / "A, B") into distinct people. */
function splitCreditNames(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/\s*[،,؛;]\s*/)) {
    const name = part.trim();
    if (!name) continue;
    const key = name.toLocaleLowerCase("fa");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out.slice(0, 8);
}

/**
 * Keep People / Publishers / Bookstores / BookPeople in sync with free-text book fields.
 */
export async function syncBookCredits(params: {
  actorUserID: string;
  bookID: string;
  author?: string | null;
  translator?: string | null;
  publisher?: string | null;
  bookstore?: string | null;
}): Promise<void> {
  const author = (params.author ?? "").trim();
  const translator = (params.translator ?? "").trim();
  const publisher = (params.publisher ?? "").trim();
  const bookstore = (params.bookstore ?? "").trim();

  await replaceRolePeople({
    actorUserID: params.actorUserID,
    bookID: params.bookID,
    role: "author",
    name: author,
    personKind: "author",
  });

  await replaceRolePeople({
    actorUserID: params.actorUserID,
    bookID: params.bookID,
    role: "translator",
    name: translator,
    personKind: "translator",
  });

  const canonical: { Publisher?: string; Bookstore?: string } = {};

  if (publisher) {
    const shared = await ensurePublisherByName({
      ownerUserID: params.actorUserID,
      name: publisher,
    });
    if (shared.Name !== publisher) canonical.Publisher = shared.Name;
  }

  if (bookstore) {
    const shared = await ensureBookstoreByName({
      ownerUserID: params.actorUserID,
      name: bookstore,
    });
    if (shared.Name !== bookstore) canonical.Bookstore = shared.Name;
  }

  // Point this book at the shared record's spelling so everyone's counts agree.
  if (canonical.Publisher || canonical.Bookstore) {
    await db
      .update(books)
      .set(canonical)
      .where(eq(books.BookID, params.bookID));
  }
}

async function replaceRolePeople(params: {
  actorUserID: string;
  bookID: string;
  role: BookPersonRole;
  name: string;
  personKind: PersonKind;
}) {
  await db
    .delete(bookPeople)
    .where(
      and(
        eq(bookPeople.BookID, params.bookID),
        eq(bookPeople.Role, params.role),
      ),
    );

  const names = splitCreditNames(params.name);
  if (names.length === 0) return;

  for (let i = 0; i < names.length; i++) {
    const person = await ensurePersonByName({
      ownerUserID: params.actorUserID,
      name: names[i]!,
      personKind: params.personKind,
    });

    await linkPersonToBook({
      actorUserID: params.actorUserID,
      bookID: params.bookID,
      personID: person.PersonID,
      role: params.role,
      sortOrder: i,
    });
  }
}

/** Backfill directory rows from existing book free-text (idempotent links). */
const DIRECTORY_SYNC_TTL_MS = 10 * 60_000;
const lastDirectorySync = new Map<string, number>();

export async function syncDirectoryFromCatalog(
  ownerUserID: string,
): Promise<void> {
  const last = lastDirectorySync.get(ownerUserID) ?? 0;
  if (Date.now() - last < DIRECTORY_SYNC_TTL_MS) return;
  lastDirectorySync.set(ownerUserID, Date.now());
  const rows = await db
    .select({
      BookID: books.BookID,
      Author: books.Author,
      Translator: books.Translator,
      Publisher: books.Publisher,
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

  for (const row of rows) {
    const authors = splitCreditNames(row.Author ?? "");
    const translators = splitCreditNames(row.Translator ?? "");
    const publisher = (row.Publisher ?? "").trim();

    for (let i = 0; i < authors.length; i++) {
      const person = await ensurePersonByName({
        ownerUserID,
        name: authors[i]!,
        personKind: "author",
      });
      await linkPersonToBook({
        actorUserID: ownerUserID,
        bookID: row.BookID,
        personID: person.PersonID,
        role: "author",
        sortOrder: i,
      });
    }

    for (let i = 0; i < translators.length; i++) {
      const person = await ensurePersonByName({
        ownerUserID,
        name: translators[i]!,
        personKind: "translator",
      });
      await linkPersonToBook({
        actorUserID: ownerUserID,
        bookID: row.BookID,
        personID: person.PersonID,
        role: "translator",
        sortOrder: i,
      });
    }

    if (publisher) {
      await ensurePublisherByName({
        ownerUserID,
        name: publisher,
      });
    }
  }
}
