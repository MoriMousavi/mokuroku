import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookPeople,
  books,
  libraries,
  type BookPersonRole,
  type PersonKind,
} from "@/lib/db/schema";
import {
  dedupePeopleForOwner,
  ensurePersonByName,
  linkPersonToBook,
} from "@/lib/people";
import { ensureBookstoreByName } from "@/lib/bookstores";
import { ensurePublisherByName } from "@/lib/publishers";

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

  // Collapse accidental duplicate people before linking.
  await dedupePeopleForOwner(params.actorUserID);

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

  if (publisher) {
    await ensurePublisherByName({
      ownerUserID: params.actorUserID,
      name: publisher,
    });
  }

  if (bookstore) {
    await ensureBookstoreByName({
      ownerUserID: params.actorUserID,
      name: bookstore,
    });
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

  if (!params.name) return;

  const person = await ensurePersonByName({
    ownerUserID: params.actorUserID,
    name: params.name,
    personKind: params.personKind,
  });

  await linkPersonToBook({
    actorUserID: params.actorUserID,
    bookID: params.bookID,
    personID: person.PersonID,
    role: params.role,
  });
}

/** Backfill directory rows from existing book free-text (idempotent links). */
export async function syncDirectoryFromCatalog(
  ownerUserID: string,
): Promise<void> {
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
    const author = (row.Author ?? "").trim();
    const translator = (row.Translator ?? "").trim();
    const publisher = (row.Publisher ?? "").trim();

    if (author) {
      const person = await ensurePersonByName({
        ownerUserID,
        name: author,
        personKind: "author",
      });
      await linkPersonToBook({
        actorUserID: ownerUserID,
        bookID: row.BookID,
        personID: person.PersonID,
        role: "author",
      });
    }

    if (translator) {
      const person = await ensurePersonByName({
        ownerUserID,
        name: translator,
        personKind: "translator",
      });
      await linkPersonToBook({
        actorUserID: ownerUserID,
        bookID: row.BookID,
        personID: person.PersonID,
        role: "translator",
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
