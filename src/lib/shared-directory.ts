import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { syncWhenChanged } from "@/lib/db/sync-state";
import {
  bookPeople,
  bookstores,
  entityUserData,
  people,
  publishers,
  type Person,
} from "@/lib/db/schema";
import {
  parsePersonRoles,
  primaryPersonRole,
  serializePersonRoles,
} from "@/lib/catalogs/person-roles";
import { encodeNameKeys, normalizeNameKey } from "@/lib/name-key";

/**
 * People, publishers and bookstores are one shared directory for all users.
 * Rows carry identity only; each user's own rating and notes live in
 * EntityUserData. Books stay per-user/per-library.
 */
export type EntityKind = "person" | "publisher" | "bookstore";

export type UserEntityData = { UserRating: number | null; Notes: string };

const EMPTY_USER_DATA: UserEntityData = { UserRating: null, Notes: "" };

function entryKey(userID: string, kind: EntityKind, entityID: string) {
  return `${userID}|${kind}|${entityID}`;
}

export async function getUserEntityData(
  userID: string,
  kind: EntityKind,
  entityIDs?: string[],
): Promise<Map<string, UserEntityData>> {
  if (entityIDs && entityIDs.length === 0) return new Map();
  const rows = await db
    .select({
      EntityID: entityUserData.EntityID,
      UserRating: entityUserData.UserRating,
      Notes: entityUserData.Notes,
    })
    .from(entityUserData)
    .where(
      and(
        eq(entityUserData.UserID, userID),
        eq(entityUserData.EntityKind, kind),
        entityIDs && entityIDs.length <= 500
          ? inArray(entityUserData.EntityID, entityIDs)
          : undefined,
      ),
    );
  return new Map(
    rows.map((r) => [
      r.EntityID,
      { UserRating: r.UserRating ?? null, Notes: r.Notes ?? "" },
    ]),
  );
}

export async function setUserEntityData(params: {
  userID: string;
  kind: EntityKind;
  entityID: string;
  userRating?: number | null;
  notes?: string;
}): Promise<UserEntityData> {
  const current =
    (await getUserEntityData(params.userID, params.kind, [params.entityID])).get(
      params.entityID,
    ) ?? EMPTY_USER_DATA;
  const next: UserEntityData = {
    UserRating:
      params.userRating !== undefined ? params.userRating : current.UserRating,
    Notes: params.notes !== undefined ? params.notes.trim() : current.Notes,
  };
  const now = new Date().toISOString();
  await db
    .insert(entityUserData)
    .values({
      EntryKey: entryKey(params.userID, params.kind, params.entityID),
      UserID: params.userID,
      EntityKind: params.kind,
      EntityID: params.entityID,
      UserRating: next.UserRating,
      Notes: next.Notes,
      ModifiedDateTime: now,
    })
    .onConflictDoUpdate({
      target: entityUserData.EntryKey,
      set: {
        UserRating: next.UserRating,
        Notes: next.Notes,
        ModifiedDateTime: now,
      },
    });
  return next;
}

export function userDataOrEmpty(
  map: Map<string, UserEntityData>,
  entityID: string,
): UserEntityData {
  return map.get(entityID) ?? EMPTY_USER_DATA;
}

export function personNameKeyList(person: {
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
    const key = normalizeNameKey(n);
    if (key) keys.add(key);
  }
  return [...keys];
}

export function encodePersonKeys(person: Parameters<typeof personNameKeyList>[0]) {
  return encodeNameKeys(personNameKeyList(person));
}

async function backfillKeys() {
  const peopleRows = await db
    .select({
      PersonID: people.PersonID,
      Name: people.Name,
      NameFa: people.NameFa,
      NameEn: people.NameEn,
      NameOriginal: people.NameOriginal,
    })
    .from(people)
    .where(eq(people.NameKeys, ""));
  for (const row of peopleRows) {
    await db
      .update(people)
      .set({ NameKeys: encodePersonKeys(row) })
      .where(eq(people.PersonID, row.PersonID));
  }

  const pubRows = await db
    .select({
      PublisherID: publishers.PublisherID,
      Name: publishers.Name,
      NameEn: publishers.NameEn,
    })
    .from(publishers)
    .where(eq(publishers.NameKeys, ""));
  for (const row of pubRows) {
    await db
      .update(publishers)
      .set({
        NameKeys: encodeNameKeys(
          [
            normalizeNameKey(row.Name),
            normalizeNameKey(row.NameEn),
          ].filter(Boolean),
        ),
      })
      .where(eq(publishers.PublisherID, row.PublisherID));
  }

  const storeRows = await db
    .select({ BookstoreID: bookstores.BookstoreID, Name: bookstores.Name })
    .from(bookstores)
    .where(eq(bookstores.NameKeys, ""));
  for (const row of storeRows) {
    await db
      .update(bookstores)
      .set({ NameKeys: encodeNameKeys([normalizeNameKey(row.Name)]) })
      .where(eq(bookstores.BookstoreID, row.BookstoreID));
  }
}

async function insertLegacyUserData(
  kind: EntityKind,
  rows: Array<{
    EntityID: string;
    OwnerUserID: string;
    UserRating: number | null;
    Notes: string;
  }>,
) {
  const now = new Date().toISOString();
  for (const row of rows) {
    await db
      .insert(entityUserData)
      .values({
        EntryKey: entryKey(row.OwnerUserID, kind, row.EntityID),
        UserID: row.OwnerUserID,
        EntityKind: kind,
        EntityID: row.EntityID,
        UserRating: row.UserRating ?? null,
        Notes: row.Notes ?? "",
        ModifiedDateTime: now,
      })
      .onConflictDoNothing();
  }
}

/** Move pre-sharing per-owner rating/notes into the per-user table. */
async function moveLegacyUserData() {
  const peopleRows = await db
    .select({
      EntityID: people.PersonID,
      OwnerUserID: people.OwnerUserID,
      UserRating: people.UserRating,
      Notes: people.Notes,
    })
    .from(people);
  const legacyPeople = peopleRows.filter(
    (r) => r.UserRating != null || (r.Notes ?? "").trim() !== "",
  );
  await insertLegacyUserData("person", legacyPeople);
  for (const row of legacyPeople) {
    await db
      .update(people)
      .set({ UserRating: null, Notes: "" })
      .where(eq(people.PersonID, row.EntityID));
  }

  const pubRows = await db
    .select({
      EntityID: publishers.PublisherID,
      OwnerUserID: publishers.OwnerUserID,
      UserRating: publishers.UserRating,
      Notes: publishers.Notes,
    })
    .from(publishers);
  const legacyPubs = pubRows.filter(
    (r) => r.UserRating != null || (r.Notes ?? "").trim() !== "",
  );
  await insertLegacyUserData("publisher", legacyPubs);
  for (const row of legacyPubs) {
    await db
      .update(publishers)
      .set({ UserRating: null, Notes: "" })
      .where(eq(publishers.PublisherID, row.EntityID));
  }

  const storeRows = await db
    .select({
      EntityID: bookstores.BookstoreID,
      OwnerUserID: bookstores.OwnerUserID,
      UserRating: bookstores.UserRating,
      Notes: bookstores.Notes,
    })
    .from(bookstores);
  const legacyStores = storeRows.filter(
    (r) => r.UserRating != null || (r.Notes ?? "").trim() !== "",
  );
  await insertLegacyUserData("bookstore", legacyStores);
  for (const row of legacyStores) {
    await db
      .update(bookstores)
      .set({ UserRating: null, Notes: "" })
      .where(eq(bookstores.BookstoreID, row.EntityID));
  }
}

async function moveUserData(
  kind: EntityKind,
  fromID: string,
  toID: string,
): Promise<void> {
  const rows = await db
    .select()
    .from(entityUserData)
    .where(
      and(
        eq(entityUserData.EntityKind, kind),
        eq(entityUserData.EntityID, fromID),
      ),
    );
  for (const row of rows) {
    await db
      .insert(entityUserData)
      .values({
        ...row,
        EntryKey: entryKey(row.UserID, kind, toID),
        EntityID: toID,
      })
      .onConflictDoNothing();
    await db
      .delete(entityUserData)
      .where(eq(entityUserData.EntryKey, row.EntryKey));
  }
}

function groupByKey<T>(rows: T[], keyOf: (row: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

/**
 * Merge active people that share the same normalized primary name.
 * Keeps the oldest record, re-links books, carries over per-user data and
 * missing fields, then soft-deletes the duplicates.
 */
async function mergeDuplicatePeople() {
  const rows = await db
    .select()
    .from(people)
    .where(eq(people.IsActive, true))
    .orderBy(asc(people.CreatedDateTime));

  const now = new Date().toISOString();
  for (const group of groupByKey(rows, (r) => normalizeNameKey(r.Name))) {
    const keeper = group[0]!;
    const patch: Partial<Person> = {};
    let roles = parsePersonRoles(keeper.Roles);

    for (const dupe of group.slice(1)) {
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

      await moveUserData("person", dupe.PersonID, keeper.PersonID);

      if (!keeper.NameFa && dupe.NameFa) patch.NameFa = dupe.NameFa;
      if (!keeper.NameEn && dupe.NameEn) patch.NameEn = dupe.NameEn;
      if (!keeper.NameOriginal && dupe.NameOriginal) {
        patch.NameOriginal = dupe.NameOriginal;
      }
      if (!keeper.PhotoPath && dupe.PhotoPath) patch.PhotoPath = dupe.PhotoPath;
      if (!keeper.Residence && dupe.Residence) patch.Residence = dupe.Residence;
      if (!keeper.ResidenceCountry && dupe.ResidenceCountry) {
        patch.ResidenceCountry = dupe.ResidenceCountry;
      }
      if (!keeper.ResidenceCity && dupe.ResidenceCity) {
        patch.ResidenceCity = dupe.ResidenceCity;
      }
      if (!keeper.BirthPlace && dupe.BirthPlace) patch.BirthPlace = dupe.BirthPlace;
      if (!keeper.DeathDate && dupe.DeathDate) patch.DeathDate = dupe.DeathDate;
      if (!keeper.DeathPlace && dupe.DeathPlace) patch.DeathPlace = dupe.DeathPlace;
      if ((keeper.Awards === "[]" || !keeper.Awards) && dupe.Awards && dupe.Awards !== "[]") {
        patch.Awards = dupe.Awards;
      }
      if ((keeper.Titles === "[]" || !keeper.Titles) && dupe.Titles && dupe.Titles !== "[]") {
        patch.Titles = dupe.Titles;
      }
      if (keeper.BirthYearGregorian == null && dupe.BirthYearGregorian != null) {
        patch.BirthYearGregorian = dupe.BirthYearGregorian;
      }
      if (keeper.BirthYearJalali == null && dupe.BirthYearJalali != null) {
        patch.BirthYearJalali = dupe.BirthYearJalali;
      }
      for (const role of parsePersonRoles(dupe.Roles)) {
        if (!roles.includes(role)) roles = [...roles, role];
      }
      Object.assign(keeper, patch);

      await db
        .update(people)
        .set({ IsActive: false, ModifiedBy: "system", ModifiedDateTime: now })
        .where(eq(people.PersonID, dupe.PersonID));
    }

    const merged = { ...keeper, ...patch };
    await db
      .update(people)
      .set({
        ...patch,
        Roles: serializePersonRoles(roles),
        PersonKind: primaryPersonRole(roles),
        NameKeys: encodePersonKeys(merged),
        ModifiedBy: "system",
        ModifiedDateTime: now,
      })
      .where(eq(people.PersonID, keeper.PersonID));
  }
}

async function mergeDuplicatePublishers() {
  const rows = await db
    .select()
    .from(publishers)
    .where(eq(publishers.IsActive, true))
    .orderBy(asc(publishers.CreatedDateTime));
  const now = new Date().toISOString();
  for (const group of groupByKey(rows, (r) => normalizeNameKey(r.Name))) {
    const keeper = group[0]!;
    for (const dupe of group.slice(1)) {
      await moveUserData("publisher", dupe.PublisherID, keeper.PublisherID);
      if (!keeper.PhotoPath && dupe.PhotoPath) {
        keeper.PhotoPath = dupe.PhotoPath;
        await db
          .update(publishers)
          .set({ PhotoPath: dupe.PhotoPath })
          .where(eq(publishers.PublisherID, keeper.PublisherID));
      }
      await db
        .update(publishers)
        .set({ IsActive: false, ModifiedBy: "system", ModifiedDateTime: now })
        .where(eq(publishers.PublisherID, dupe.PublisherID));
    }
  }
}

async function mergeDuplicateBookstores() {
  const rows = await db
    .select()
    .from(bookstores)
    .where(eq(bookstores.IsActive, true))
    .orderBy(asc(bookstores.CreatedDateTime));
  const now = new Date().toISOString();
  for (const group of groupByKey(rows, (r) => normalizeNameKey(r.Name))) {
    const keeper = group[0]!;
    const patch: Partial<typeof keeper> = {};
    for (const dupe of group.slice(1)) {
      await moveUserData("bookstore", dupe.BookstoreID, keeper.BookstoreID);
      if (!keeper.PhotoPath && dupe.PhotoPath) patch.PhotoPath = dupe.PhotoPath;
      if (!keeper.Address && dupe.Address) patch.Address = dupe.Address;
      if (dupe.IsBuiltin) patch.IsBuiltin = true;
      Object.assign(keeper, patch);
      await db
        .update(bookstores)
        .set({ IsActive: false, ModifiedBy: "system", ModifiedDateTime: now })
        .where(eq(bookstores.BookstoreID, dupe.BookstoreID));
    }
    if (Object.keys(patch).length > 0) {
      await db
        .update(bookstores)
        .set(patch)
        .where(eq(bookstores.BookstoreID, keeper.BookstoreID));
    }
  }
}

let ready: Promise<void> | null = null;

/**
 * One-time (per process, idempotent) preparation of the shared directory:
 * match keys, per-user rating/notes migration, and global duplicate merge.
 */
const sharedDirectoryFingerprint = sql`
  SELECT md5(jsonb_build_array(
    'shared-directory-v1',
    (SELECT coalesce(jsonb_agg(jsonb_build_array(
       p."PersonID", p."OwnerUserID", p."Name", p."NameKeys", p."NameFa",
       p."NameEn", p."NameOriginal", p."IsActive", p."UserRating", p."Notes"
     ) ORDER BY p."PersonID"), '[]'::jsonb) FROM "People" p),
    (SELECT coalesce(jsonb_agg(jsonb_build_array(
       p."PublisherID", p."OwnerUserID", p."Name", p."NameKeys", p."NameEn",
       p."IsActive", p."UserRating", p."Notes"
     ) ORDER BY p."PublisherID"), '[]'::jsonb) FROM "Publishers" p),
    (SELECT coalesce(jsonb_agg(jsonb_build_array(
       b."BookstoreID", b."OwnerUserID", b."Name", b."NameKeys",
       b."IsActive", b."UserRating", b."Notes"
     ) ORDER BY b."BookstoreID"), '[]'::jsonb) FROM "Bookstores" b),
    (SELECT "Value" FROM "AppMeta" WHERE "Key" = 'bookstore_is_in_person_v1')
  )::text)
`;

export function ensureSharedDirectory(): Promise<void> {
  ready ??= syncWhenChanged(
    "shared_directory_sync",
    sharedDirectoryFingerprint,
    async () => {
      await backfillKeys();
      await moveLegacyUserData();
      await mergeDuplicatePeople();
      await mergeDuplicatePublishers();
      await mergeDuplicateBookstores();
      const { backfillBookstoreChannelFlags } = await import("@/lib/bookstores");
      await backfillBookstoreChannelFlags();
    },
  ).catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}
