import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  bookPeople,
  books,
  libraries,
  type BookPersonRole,
  type PersonKind,
} from "@/lib/db/schema";
import { isAdminUser } from "@/lib/admin";
import { queueInlineCatalogCreate } from "@/lib/catalog-approvals";
import {
  ensurePersonByName,
  findPersonByNormalizedName,
  linkPersonToBook,
} from "@/lib/people";
import { ensureBookstoreByName } from "@/lib/bookstores";
import {
  ensurePublisherByName,
  findPublisherByName,
} from "@/lib/publishers";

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
 * New names typed inline (not already in the shared catalogs) go to the admin approval
 * queue for non-admins instead of entering the catalogs immediately.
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
  const admin = await isAdminUser(params.actorUserID);

  await replaceRolePeople({
    actorUserID: params.actorUserID,
    bookID: params.bookID,
    role: "author",
    name: author,
    personKind: "author",
    admin,
  });

  await replaceRolePeople({
    actorUserID: params.actorUserID,
    bookID: params.bookID,
    role: "translator",
    name: translator,
    personKind: "translator",
    admin,
  });

  const canonical: { Publisher?: string; Bookstore?: string } = {};

  if (publisher) {
    if (admin) {
      const shared = await ensurePublisherByName({
        ownerUserID: params.actorUserID,
        name: publisher,
      });
      if (shared.Name !== publisher) canonical.Publisher = shared.Name;
    } else {
      const existing = await findPublisherByName(
        params.actorUserID,
        publisher,
      );
      if (existing) {
        if (existing.Name !== publisher) canonical.Publisher = existing.Name;
      } else {
        await queueInlineCatalogCreate({
          actorUserID: params.actorUserID,
          entityKind: "publisher",
          name: publisher,
          source: "book_form",
        });
      }
    }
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
  admin: boolean;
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
    const creditName = names[i]!;
    if (params.admin) {
      const person = await ensurePersonByName({
        ownerUserID: params.actorUserID,
        name: creditName,
        personKind: params.personKind,
      });
      await linkPersonToBook({
        actorUserID: params.actorUserID,
        bookID: params.bookID,
        personID: person.PersonID,
        role: params.role,
        sortOrder: i,
      });
      continue;
    }

    const existing = await findPersonByNormalizedName(creditName);
    if (existing) {
      // Existing person: for translators, ensurePerson merges the Translator
      // checkbox when the actor may edit (creator/admin). Never creates here.
      const person =
        params.personKind === "translator"
          ? await ensurePersonByName({
              ownerUserID: params.actorUserID,
              name: creditName,
              personKind: "translator",
            })
          : existing;
      await linkPersonToBook({
        actorUserID: params.actorUserID,
        bookID: params.bookID,
        personID: person.PersonID,
        role: params.role,
        sortOrder: i,
      });
      continue;
    }

    await queueInlineCatalogCreate({
      actorUserID: params.actorUserID,
      entityKind: "person",
      name: creditName,
      personKind: params.personKind,
      source: "book_form",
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

  const admin = await isAdminUser(ownerUserID);

  for (const row of rows) {
    const authors = splitCreditNames(row.Author ?? "");
    const translators = splitCreditNames(row.Translator ?? "");
    const publisher = (row.Publisher ?? "").trim();

    for (let i = 0; i < authors.length; i++) {
      const name = authors[i]!;
      const person = admin
        ? await ensurePersonByName({
            ownerUserID,
            name,
            personKind: "author",
          })
        : await findPersonByNormalizedName(name);
      if (!person) continue;
      await linkPersonToBook({
        actorUserID: ownerUserID,
        bookID: row.BookID,
        personID: person.PersonID,
        role: "author",
        sortOrder: i,
      });
    }

    for (let i = 0; i < translators.length; i++) {
      const name = translators[i]!;
      const person = admin
        ? await ensurePersonByName({
            ownerUserID,
            name,
            personKind: "translator",
          })
        : await findPersonByNormalizedName(name);
      if (!person) continue;
      await linkPersonToBook({
        actorUserID: ownerUserID,
        bookID: row.BookID,
        personID: person.PersonID,
        role: "translator",
        sortOrder: i,
      });
    }

    if (publisher && admin) {
      await ensurePublisherByName({
        ownerUserID,
        name: publisher,
      });
    }
  }
}
