import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { syncWhenChanged } from "@/lib/db/sync-state";
import { ensureSharedDirectory } from "@/lib/shared-directory";
import { decodeNameKeys, normalizeNameKey } from "@/lib/name-key";
import { rolesFromPerson } from "@/lib/catalogs/person-roles";
import { db } from "@/lib/db";
import {
  bookPeople,
  books,
  libraries,
  people,
  publishers,
  type BookPersonRole,
  type Person,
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
const directoryFingerprint = (ownerUserID: string) => sql`
  SELECT md5(jsonb_build_array(
    'directory-v1',
    (SELECT jsonb_build_array(u."Role", u."IsActive") FROM "Users" u
      WHERE u."UserID" = ${ownerUserID}),
    (SELECT coalesce(jsonb_agg(jsonb_build_array(
        b."BookID", b."Author", b."Translator", b."Publisher"
      ) ORDER BY b."BookID"), '[]'::jsonb)
     FROM "Books" b
     INNER JOIN "Libraries" l ON l."LibraryID" = b."LibraryID"
     WHERE b."IsActive" = true AND l."IsActive" = true
       AND l."OwnerUserID" = ${ownerUserID}),
    (SELECT coalesce(jsonb_agg(jsonb_build_array(
        p."PersonID", p."NameKeys", p."Roles", p."PersonKind", p."OwnerUserID"
      ) ORDER BY p."PersonID"), '[]'::jsonb)
     FROM "People" p WHERE p."IsActive" = true),
    (SELECT coalesce(jsonb_agg(jsonb_build_array(
        p."PublisherID", p."NameKeys"
      ) ORDER BY p."PublisherID"), '[]'::jsonb)
     FROM "Publishers" p WHERE p."IsActive" = true),
    (SELECT coalesce(jsonb_agg(jsonb_build_array(
        bp."BookPersonID", bp."BookID", bp."PersonID", bp."Role", bp."SortOrder"
      ) ORDER BY bp."BookPersonID"), '[]'::jsonb)
     FROM "BookPeople" bp
     INNER JOIN "Books" b ON b."BookID" = bp."BookID"
     INNER JOIN "Libraries" l ON l."LibraryID" = b."LibraryID"
     WHERE b."IsActive" = true AND l."IsActive" = true
       AND l."OwnerUserID" = ${ownerUserID})
  )::text)
`;

const directoryInflight = new Map<string, Promise<void>>();

export function syncDirectoryFromCatalog(ownerUserID: string): Promise<void> {
  const running = directoryInflight.get(ownerUserID);
  if (running) return running;
  const task = (async () => {
    await ensureSharedDirectory();
    await syncWhenChanged(
      `directory_sync:${ownerUserID}`,
      directoryFingerprint(ownerUserID),
      () => runDirectorySync(ownerUserID),
    );
  })().finally(() => directoryInflight.delete(ownerUserID));
  directoryInflight.set(ownerUserID, task);
  return task;
}

function indexNames<T extends { NameKeys: string }>(rows: T[]): Map<string, T> {
  const index = new Map<string, T>();
  for (const row of rows) {
    for (const key of decodeNameKeys(row.NameKeys)) {
      if (!index.has(key)) index.set(key, row);
    }
  }
  return index;
}

async function loadPeopleIndex() {
  return indexNames(
    await db
      .select()
      .from(people)
      .where(eq(people.IsActive, true))
      .orderBy(asc(people.CreatedDateTime), asc(people.PersonID)),
  );
}

async function loadPublisherIndex() {
  return indexNames(
    await db
      .select({ NameKeys: publishers.NameKeys })
      .from(publishers)
      .where(eq(publishers.IsActive, true))
      .orderBy(asc(publishers.CreatedDateTime), asc(publishers.PublisherID)),
  );
}

async function runDirectorySync(ownerUserID: string): Promise<void> {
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
  if (rows.length === 0) return;

  await ensureSharedDirectory();
  let peopleIndex = await loadPeopleIndex();
  let publisherIndex = admin
    ? await loadPublisherIndex()
    : new Map<string, { NameKeys: string }>();

  const links = new Map<
    string,
    Array<{ BookPersonID: string; SortOrder: number }>
  >();
  const linkKey = (bookID: string, personID: string, role: string) =>
    JSON.stringify([bookID, personID, role]);
  for (let i = 0; i < rows.length; i += 500) {
    const ids = rows.slice(i, i + 500).map((r) => r.BookID);
    const existing = await db
      .select()
      .from(bookPeople)
      .where(inArray(bookPeople.BookID, ids));
    for (const link of existing) {
      const key = linkKey(link.BookID, link.PersonID, link.Role);
      const list = links.get(key) ?? [];
      list.push({ BookPersonID: link.BookPersonID, SortOrder: link.SortOrder });
      links.set(key, list);
    }
  }

  const inserts: Array<typeof bookPeople.$inferInsert> = [];
  const updates: Array<{ id: string; order: number }> = [];
  const now = new Date().toISOString();

  for (const row of rows) {
    const groups: Array<{ role: "author" | "translator"; names: string[] }> = [
      { role: "author", names: splitCreditNames(row.Author ?? "") },
      { role: "translator", names: splitCreditNames(row.Translator ?? "") },
    ];
    for (const group of groups) {
      for (let i = 0; i < group.names.length; i++) {
        const name = group.names[i]!;
        const key = normalizeNameKey(name);
        let person: Person | null | undefined = key
          ? peopleIndex.get(key)
          : null;

        const needsOriginal =
          !person ||
          (group.role === "translator" &&
            !rolesFromPerson(person).includes("translator"));

        if (needsOriginal) {
          if (admin) {
            person = await ensurePersonByName({
              ownerUserID,
              name,
              personKind: group.role,
            });
            peopleIndex = await loadPeopleIndex();
          } else if (!person) {
            // A non-admin never creates a missing directory person here.
            continue;
          } else {
            person = await ensurePersonByName({
              ownerUserID,
              name,
              personKind: "translator",
            });
            peopleIndex = await loadPeopleIndex();
          }
        }
        if (!person) continue;

        const k = linkKey(row.BookID, person.PersonID, group.role);
        const existing = links.get(k);
        if (existing && existing.length > 1) {
          await linkPersonToBook({
            actorUserID: ownerUserID,
            bookID: row.BookID,
            personID: person.PersonID,
            role: group.role,
            sortOrder: i,
          });
        } else if (existing && existing.length === 1) {
          const link = existing[0]!;
          if (link.SortOrder !== i) {
            link.SortOrder = i;
            updates.push({ id: link.BookPersonID, order: i });
          }
        } else {
          const id = randomUUID();
          inserts.push({
            BookPersonID: id,
            BookID: row.BookID,
            PersonID: person.PersonID,
            Role: group.role,
            SortOrder: i,
            CreatedBy: ownerUserID,
            CreatedDateTime: now,
          });
          links.set(k, [{ BookPersonID: id, SortOrder: i }]);
        }
      }
    }

    const publisher = (row.Publisher ?? "").trim();
    if (publisher && admin) {
      const key = normalizeNameKey(publisher);
      if (!key || !publisherIndex.has(key)) {
        await ensurePublisherByName({ ownerUserID, name: publisher });
        publisherIndex = await loadPublisherIndex();
      }
    }
  }

  // Duplicate aliases within one role are uncommon; apply the final order to
  // pending inserts as well as to existing links.
  const finalOrders = new Map(updates.map((u) => [u.id, u.order]));
  const insertedIDs = new Set(inserts.map((r) => r.BookPersonID));
  for (const insert of inserts) {
    const order = finalOrders.get(insert.BookPersonID);
    if (order !== undefined) insert.SortOrder = order;
  }
  for (let i = 0; i < inserts.length; i += 200) {
    await db.insert(bookPeople).values(inserts.slice(i, i + 200));
  }
  const existingUpdates = [...finalOrders]
    .filter(([id]) => !insertedIDs.has(id))
    .map(([id, order]) => ({ id, order }));
  for (let i = 0; i < existingUpdates.length; i += 200) {
    await db.execute(sql`
      UPDATE "BookPeople" AS bp
      SET "SortOrder" = v."order"
      FROM jsonb_to_recordset(${JSON.stringify(existingUpdates.slice(i, i + 200))}::jsonb)
        AS v(id text, "order" integer)
      WHERE bp."BookPersonID" = v.id
    `);
  }
}
