import { randomUUID } from "node:crypto";
import { and, asc, eq, like, ne } from "drizzle-orm";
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
import { compareHonorThenRating, normalizeHonorTier, type HonorTier } from "@/lib/honor-tier";
import { shuffle } from "@/lib/shuffle";
import {
  normalizeCatalogWorks,
  parseCatalogWorks,
  serializeCatalogWorks,
} from "@/lib/catalogs/catalog-works";
import {
  composeResidence,
  normalizeDeathDate,
  parseAwardList,
  serializeAwardList,
  serializeTitleList,
} from "@/lib/catalogs/person-fields";
import { isValidHijriYear } from "@/lib/dates/hijri";
import {
  isValidGregorianYear,
  isValidJalaliYear,
  yearsCompatible,
} from "@/lib/dates/jalali";
import { workIdentityKey } from "@/lib/work-identity";
import {
  escapeLike,
  nameKeysMatchQuery,
  normalizeNameKey,
  personNamesMatchQuery,
} from "@/lib/name-key";
import {
  encodePersonKeys,
  ensureSharedDirectory,
  getUserEntityData,
  personNameKeyList,
  setUserEntityData,
  userDataOrEmpty,
} from "@/lib/shared-directory";
import { isAdminUser } from "@/lib/admin";

export function isPersonKind(value: string): value is PersonKind {
  return (PERSON_KINDS as readonly string[]).includes(value);
}

/**
 * When a person is used as translator from the book form, ensure the
 * Translator role checkbox is set so they stay in the translator picker list.
 * Does not promote translator to primary kind if other roles already exist.
 */
async function ensureTranslatorRoleFlag(
  actorUserID: string,
  person: Person,
): Promise<Person> {
  const roles = rolesFromPerson(person);
  if (roles.includes("translator")) return person;

  const admin = await isAdminUser(actorUserID);
  const isCreator = person.OwnerUserID === actorUserID;
  if (!admin && !isCreator) return person;

  try {
    await updatePerson({
      ownerUserID: actorUserID,
      personID: person.PersonID,
      adminForce: admin,
      // Keep existing primary role first; append translator.
      roles: [...roles, "translator"],
    });
  } catch {
    return person;
  }

  const refreshed = await db
    .select()
    .from(people)
    .where(and(eq(people.PersonID, person.PersonID), eq(people.IsActive, true)))
    .limit(1)
    .then((rows) => rows[0]);
  return refreshed ?? person;
}

export const normalizePersonNameKey = normalizeNameKey;

const personNameKeys = personNameKeyList;

/** A shared person as seen by one user (own rating/notes applied). */
export type PersonView = Omit<
  Person,
  "OwnerUserID" | "CreatedBy" | "ModifiedBy" | "NameKeys"
> & { CanEdit: boolean };

function toPersonView(
  row: Person,
  viewerUserID: string,
  data: { UserRating: number | null; Notes: string },
): PersonView {
  const {
    OwnerUserID,
    CreatedBy: _createdBy,
    ModifiedBy: _modifiedBy,
    NameKeys: _nameKeys,
    ...rest
  } = row;
  void _createdBy;
  void _modifiedBy;
  void _nameKeys;
  return {
    ...rest,
    PhotoPath: row.PhotoPath ?? null,
    UserRating: data.UserRating,
    Notes: data.Notes,
    CanEdit: OwnerUserID === viewerUserID,
  };
}

export type PersonDirectoryItem = PersonView & { BookCount: number };

function awardToken(value: string): string {
  return value
    .replace(/\u200c/g, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, "")
    .toLowerCase();
}

export async function listPeopleForUser(
  viewerUserID: string,
  opts?: {
    kind?: PersonKind;
    roles?: PersonKind[];
    tiers?: HonorTier[];
    awards?: string[];
    ratingAbove?: number;
    scores?: string[];
    query?: string;
    sort?: "random" | "rating" | "name" | "country" | "books";
    seed?: number;
    page?: number;
    pageSize?: number;
  },
): Promise<{ items: PersonDirectoryItem[]; total: number }> {
  await ensureSharedDirectory();

  let rows = await db
    .select()
    .from(people)
    .where(eq(people.IsActive, true))
    .orderBy(asc(people.Name));

  const queryRaw = opts?.query?.trim() ?? "";
  if (queryRaw) {
    const qKey = normalizeNameKey(queryRaw);
    rows = rows.filter((row) => {
      if (nameKeysMatchQuery(row.NameKeys, queryRaw)) return true;
      // Always match live name fields so every defined person is findable,
      // even when NameKeys is stale/empty or spacing differs (محمدعلی vs محمد علی).
      if (
        personNamesMatchQuery(
          [row.Name, row.NameFa, row.NameEn, row.NameOriginal],
          queryRaw,
        )
      ) {
        return true;
      }
      if (!qKey) return false;
      const blob = normalizeNameKey(
        [
          row.Residence,
          row.ResidenceCity,
          row.BirthPlace,
          row.DeathPlace,
          row.Awards,
          row.Titles,
          row.Notes,
        ].join(" "),
      );
      return blob.includes(qKey);
    });
  }

  const roleFilter = [
    ...(opts?.roles ?? []),
    ...(opts?.kind ? [opts.kind] : []),
  ];
  if (roleFilter.length > 0) {
    rows = rows.filter((row) => {
      const roles = rolesFromPerson(row);
      return roleFilter.some(
        (kind) => roles.includes(kind) || row.PersonKind === kind,
      );
    });
  }

  const tierFilter = (opts?.tiers ?? []).filter(
    (tier): tier is Exclude<HonorTier, ""> =>
      tier === "gold" || tier === "silver" || tier === "bronze",
  );
  if (tierFilter.length > 0) {
    rows = rows.filter((row) =>
      tierFilter.includes(normalizeHonorTier(row.MythicTier) as Exclude<HonorTier, "">),
    );
  }

  const awardFilter = (opts?.awards ?? []).map(awardToken).filter(Boolean);
  if (awardFilter.length > 0) {
    rows = rows.filter((row) => {
      const owned = parseAwardList(row.Awards).map(awardToken);
      return awardFilter.some((wanted) =>
        owned.some(
          (name) => name.includes(wanted) || wanted.includes(name),
        ),
      );
    });
  }

  if (rows.length === 0) return { items: [], total: 0 };

  const ownerLibs = eq(libraries.OwnerUserID, viewerUserID);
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

  const userData = await getUserEntityData(viewerUserID, "person");
  let items = rows.map((r) => ({
    ...toPersonView(r, viewerUserID, userDataOrEmpty(userData, r.PersonID)),
    BookCount: counts.get(r.PersonID)?.size ?? 0,
  }));

  if (opts?.ratingAbove != null && Number.isFinite(opts.ratingAbove)) {
    const min = opts.ratingAbove;
    items = items.filter(
      (item) => item.UserRating != null && item.UserRating > min,
    );
  }

  const scoreTokens = opts?.scores ?? [];
  if (scoreTokens.length > 0) {
    const tiers = new Set<"gold" | "silver" | "bronze">();
    const numbers = new Set<number>();
    for (const token of scoreTokens) {
      if (token === "gold" || token === "legend-gold") tiers.add("gold");
      else if (token === "silver" || token === "legend-silver") tiers.add("silver");
      else if (token === "bronze" || token === "legend-bronze") tiers.add("bronze");
      else {
        const n = Number(token);
        if (Number.isInteger(n) && n >= 0 && n <= 10) numbers.add(n);
      }
    }
    items = items.filter((item) => {
      const tier = normalizeHonorTier(item.MythicTier);
      if (tier && tiers.has(tier)) return true;
      if (item.UserRating == null || numbers.size === 0) return false;
      const rating = item.UserRating;
      for (const n of numbers) {
        if (n === 10 ? rating >= 10 : rating >= n && rating < n + 1) return true;
      }
      return false;
    });
  }

  const sort = opts?.sort ?? "random";
  if (sort === "random") {
    const seed = opts?.seed;
    if (seed != null && Number.isFinite(seed)) {
      const rank = (id: string) => {
        let h = seed | 0;
        for (let i = 0; i < id.length; i++) {
          h = Math.imul(h ^ id.charCodeAt(i), 16777619);
        }
        return h >>> 0;
      };
      items = [...items].sort(
        (a, b) => rank(a.PersonID) - rank(b.PersonID) || a.Name.localeCompare(b.Name, "fa"),
      );
    } else {
      items = shuffle(items);
    }
  } else {
    items = [...items].sort((a, b) => {
      if (sort === "name") {
        return a.Name.localeCompare(b.Name, "fa");
      }
      if (sort === "country") {
        const c = (a.Nationality || "").localeCompare(b.Nationality || "", "en");
        return c !== 0 ? c : a.Name.localeCompare(b.Name, "fa");
      }
      if (sort === "books") {
        const byCount = (b.BookCount ?? 0) - (a.BookCount ?? 0);
        return byCount !== 0 ? byCount : a.Name.localeCompare(b.Name, "fa");
      }
      const byHonor = compareHonorThenRating(
        { tier: a.MythicTier, rating: a.UserRating },
        { tier: b.MythicTier, rating: b.UserRating },
      );
      if (byHonor !== 0) return byHonor;
      return a.Name.localeCompare(b.Name, "fa");
    });
  }

  const total = items.length;
  const requested = opts?.pageSize ?? 20;
  if (requested === 0) return { items, total };
  const pageSize = Math.min(Math.max(requested, 1), 500);
  const page = Math.max(opts?.page ?? 1, 1);
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total };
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

type PersonCoreInput = {
  name: string;
  nameFa?: string;
  nameEn?: string;
  nameOriginal?: string;
  personKind?: PersonKind;
  roles?: string[];
  nationality?: string;
  birthYearGregorian?: number | null;
  birthYearJalali?: number | null;
  birthYearHijri?: number | null;
  birthIsBeforeChrist?: boolean;
  birthPlace?: string;
  deathDate?: string;
  deathYearHijri?: number | null;
  deathIsBeforeChrist?: boolean;
  deathPlace?: string;
  residenceCountry?: string;
  residenceCity?: string;
  residence?: string;
  awards?: string[];
  titles?: string[];
  works?: unknown;
  relatedLinksJson?: string;
  mythicTier?: string;
  birthCountry?: string;
  birthCity?: string;
  deathCountry?: string;
  deathCity?: string;
  photoPath?: string | null;
};

function resolveCalendarYears(input: {
  gy: number | null;
  jy: number | null;
  hy: number | null;
  beforeChrist: boolean;
  mismatch: "birth_years_mismatch" | "invalid_death_date";
}): {
  gy: number | null;
  jy: number | null;
  hy: number | null;
  beforeChrist: boolean;
} {
  const bad =
    input.mismatch === "birth_years_mismatch"
      ? "invalid_birth_year"
      : "invalid_death_date";
  if (input.beforeChrist) {
    if (input.gy != null && !isValidGregorianYear(input.gy)) {
      throw new Error(bad);
    }
    return {
      gy: input.gy,
      jy: null,
      hy: null,
      beforeChrist: input.gy != null,
    };
  }
  if (input.gy != null && !isValidGregorianYear(input.gy)) {
    throw new Error(bad);
  }
  if (input.jy != null && !isValidJalaliYear(input.jy)) {
    throw new Error(bad);
  }
  if (input.hy != null && !isValidHijriYear(input.hy)) {
    throw new Error(bad);
  }
  if (!yearsCompatible(input.gy, input.jy, input.hy)) {
    throw new Error(input.mismatch);
  }
  return {
    gy: input.gy,
    jy: input.jy,
    hy: input.hy,
    beforeChrist: false,
  };
}

export function assertDeathOrder(input: {
  birthYear: number | null;
  birthBeforeChrist: boolean;
  deathDate: string;
  deathBeforeChrist: boolean;
}) {
  if (!input.deathDate || input.birthYear == null) return;
  const year = Number((/^(\d{1,4})/.exec(input.deathDate) ?? [])[1] ?? NaN);
  if (!Number.isInteger(year)) return;
  if (!input.birthBeforeChrist && input.deathBeforeChrist) {
    throw new Error("death_before_birth");
  }
  if (
    input.birthBeforeChrist === input.deathBeforeChrist &&
    (input.birthBeforeChrist ? year > input.birthYear : year < input.birthYear)
  ) {
    throw new Error("death_before_birth");
  }
}

export async function personYearFacts(personID: string) {
  const [row] = await db
    .select({
      BirthYearGregorian: people.BirthYearGregorian,
      BirthIsBeforeChrist: people.BirthIsBeforeChrist,
      DeathDate: people.DeathDate,
      DeathIsBeforeChrist: people.DeathIsBeforeChrist,
    })
    .from(people)
    .where(eq(people.PersonID, personID))
    .limit(1);
  return row ?? null;
}

function resolveDeathCalendar(input: {
  deathDate: string;
  hijri: number | null;
  beforeChrist: boolean;
  birthYear: number | null;
  birthBeforeChrist: boolean;
}): { deathDate: string; hijri: number | null; beforeChrist: boolean } {
  if (!input.deathDate) {
    return { deathDate: "", hijri: null, beforeChrist: false };
  }
  const year = Number((/^(\d{1,4})/.exec(input.deathDate) ?? [])[1] ?? NaN);
  const gy = Number.isInteger(year) ? year : null;
  const resolved = resolveCalendarYears({
    gy,
    jy: null,
    hy: input.beforeChrist ? null : input.hijri,
    beforeChrist: input.beforeChrist,
    mismatch: "invalid_death_date",
  });
  if (gy != null && input.birthYear != null) {
    if (!input.birthBeforeChrist && resolved.beforeChrist) {
      throw new Error("death_before_birth");
    }
    if (
      input.birthBeforeChrist === resolved.beforeChrist &&
      (input.birthBeforeChrist ? gy > input.birthYear : gy < input.birthYear)
    ) {
      throw new Error("death_before_birth");
    }
  }
  return {
    deathDate: input.deathDate,
    hijri: resolved.hy,
    beforeChrist: resolved.beforeChrist,
  };
}

async function createPersonRow(
  creatorUserID: string,
  params: PersonCoreInput,
): Promise<Person> {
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
  const birth = resolveCalendarYears({
    gy: params.birthYearGregorian ?? null,
    jy: params.birthYearJalali ?? null,
    hy: params.birthYearHijri ?? null,
    beforeChrist: params.birthIsBeforeChrist === true,
    mismatch: "birth_years_mismatch",
  });
  const death = resolveDeathCalendar({
    deathDate: normalizeDeathDate(params.deathDate),
    hijri: params.deathYearHijri ?? null,
    beforeChrist: params.deathIsBeforeChrist === true,
    birthYear: birth.gy,
    birthBeforeChrist: birth.beforeChrist,
  });

  const now = new Date().toISOString();
  const row: Person = {
    PersonID: randomUUID(),
    OwnerUserID: creatorUserID,
    Name: names.name,
    NameKeys: encodePersonKeys({
      Name: names.name,
      NameFa: names.nameFa,
      NameEn: names.nameEn,
      NameOriginal: names.nameOriginal,
    }),
    NameFa: names.nameFa,
    NameEn: names.nameEn,
    NameOriginal: names.nameOriginal,
    PersonKind: personKind,
    Roles: serializePersonRoles(roles),
    Nationality: nationality,
    BirthYearGregorian: birth.gy,
    BirthYearJalali: birth.jy,
    BirthYearHijri: birth.hy,
    BirthIsBeforeChrist: birth.beforeChrist,
    BirthPlace: (params.birthPlace ?? "").trim(),
    BirthCountry: (params.birthCountry ?? "").trim(),
    BirthCity: (params.birthCity ?? "").trim(),
    DeathDate: death.deathDate,
    DeathYearHijri: death.hijri,
    DeathIsBeforeChrist: death.beforeChrist,
    DeathPlace: (params.deathPlace ?? "").trim(),
    DeathCountry: (params.deathCountry ?? "").trim(),
    DeathCity: (params.deathCity ?? "").trim(),
    ResidenceCountry: isCountryCode(params.residenceCountry)
      ? (params.residenceCountry ?? "")
      : (params.residenceCountry ?? "").trim(),
    ResidenceCity: (params.residenceCity ?? "").trim(),
    Residence: composeResidence({
      residenceCountry: params.residenceCountry,
      residenceCity: params.residenceCity,
      birthPlace: params.birthPlace,
      residence: params.residence,
    }),
    Awards: serializeAwardList(params.awards ?? []),
    Titles: serializeTitleList(params.titles ?? []),
    Works: serializeCatalogWorks(normalizeCatalogWorks(params.works ?? [])),
    RelatedLinks: params.relatedLinksJson ?? "[]",
    MythicTier: normalizeHonorTier(params.mythicTier),
    Notes: "",
    PhotoPath: params.photoPath ?? null,
    UserRating: null,
    IsActive: true,
    CreatedBy: creatorUserID,
    CreatedDateTime: now,
    ModifiedBy: creatorUserID,
    ModifiedDateTime: now,
  };
  await db.insert(people).values(row);
  return row;
}

/** Oldest active person with a name key equal to the given name. */
async function findPersonByKey(
  key: string,
  excludePersonID?: string,
): Promise<Person | null> {
  if (!key) return null;
  return db
    .select()
    .from(people)
    .where(
      and(
        eq(people.IsActive, true),
        like(people.NameKeys, `%|${escapeLike(key)}|%`),
        excludePersonID ? ne(people.PersonID, excludePersonID) : undefined,
      ),
    )
    .orderBy(asc(people.CreatedDateTime), asc(people.PersonID))
    .limit(1)
    .then((rows) => rows[0] ?? null);
}

export async function findPersonByNormalizedName(
  name: string,
): Promise<Person | null> {
  await ensureSharedDirectory();
  return findPersonByKey(normalizeNameKey(name));
}

/**
 * Reuse the shared person matching this name (any script field), or create it.
 * `created` tells whether a new shared record was made.
 */
export async function ensurePersonByNameDetailed(params: {
  actorUserID: string;
  name: string;
  personKind?: PersonKind;
  core?: Omit<PersonCoreInput, "name">;
}): Promise<{ person: Person; created: boolean }> {
  const name = params.name.trim();
  if (!name) throw new Error("name_required");

  const wantedKind = params.core?.personKind ?? params.personKind;

  const existing = await findPersonByNormalizedName(name);
  if (existing) {
    // Author picks any person without forcing the Author checkbox.
    // Translator create/pick must keep the Translator checkbox so the
    // filtered translator list stays correct.
    if (wantedKind === "translator") {
      return {
        person: await ensureTranslatorRoleFlag(params.actorUserID, existing),
        created: false,
      };
    }
    return { person: existing, created: false };
  }

  const person = await createPersonRow(params.actorUserID, {
    ...params.core,
    name,
    personKind: params.core?.personKind ?? params.personKind ?? "author",
  });

  // If two users created the same person at once, the oldest record wins.
  const winner = await findPersonByKey(normalizeNameKey(name));
  if (winner && winner.PersonID !== person.PersonID) {
    await db
      .update(people)
      .set({
        IsActive: false,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: new Date().toISOString(),
      })
      .where(eq(people.PersonID, person.PersonID));
    if (wantedKind === "translator") {
      return {
        person: await ensureTranslatorRoleFlag(params.actorUserID, winner),
        created: false,
      };
    }
    return { person: winner, created: false };
  }
  return { person, created: true };
}

export async function ensurePersonByName(params: {
  ownerUserID: string;
  name: string;
  personKind?: PersonKind;
}): Promise<Person> {
  const { person } = await ensurePersonByNameDetailed({
    actorUserID: params.ownerUserID,
    name: params.name,
    personKind: params.personKind,
  });
  return person;
}

const CORE_PERSON_FIELDS = [
  "Name",
  "NameFa",
  "NameEn",
  "NameOriginal",
  "PersonKind",
  "Roles",
  "Nationality",
  "BirthYearGregorian",
  "BirthYearJalali",
  "BirthYearHijri",
  "BirthIsBeforeChrist",
  "BirthPlace",
  "BirthCountry",
  "BirthCity",
  "DeathDate",
  "DeathYearHijri",
  "DeathIsBeforeChrist",
  "DeathPlace",
  "DeathCountry",
  "DeathCity",
  "ResidenceCountry",
  "ResidenceCity",
  "Residence",
  "Awards",
  "Titles",
  "Works",
  "RelatedLinks",
  "MythicTier",
  "PhotoPath",
] as const;

export async function updatePerson(params: {
  ownerUserID: string;
  personID: string;
  /** Admins may edit shared core fields they did not create. */
  adminForce?: boolean;
  name?: string;
  nameFa?: string;
  nameEn?: string;
  nameOriginal?: string;
  personKind?: PersonKind;
  roles?: string[];
  nationality?: string;
  birthYearGregorian?: number | null;
  birthYearJalali?: number | null;
  birthYearHijri?: number | null;
  birthIsBeforeChrist?: boolean;
  birthPlace?: string;
  deathDate?: string;
  deathYearHijri?: number | null;
  deathIsBeforeChrist?: boolean;
  deathPlace?: string;
  residenceCountry?: string;
  residenceCity?: string;
  residence?: string;
  awards?: string[];
  titles?: string[];
  works?: unknown;
  relatedLinksJson?: string;
  mythicTier?: string;
  birthCountry?: string;
  birthCity?: string;
  deathCountry?: string;
  deathCity?: string;
  notes?: string;
  photoPath?: string | null;
  userRating?: number | null;
}): Promise<PersonView> {
  await ensureSharedDirectory();
  const actor = params.ownerUserID;
  const existing = await db
    .select()
    .from(people)
    .where(
      and(eq(people.PersonID, params.personID), eq(people.IsActive, true)),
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

  const birth = resolveCalendarYears({
    gy:
      params.birthYearGregorian !== undefined
        ? params.birthYearGregorian
        : existing.BirthYearGregorian,
    jy:
      params.birthYearJalali !== undefined
        ? params.birthYearJalali
        : existing.BirthYearJalali,
    hy:
      params.birthYearHijri !== undefined
        ? params.birthYearHijri
        : existing.BirthYearHijri,
    beforeChrist:
      params.birthIsBeforeChrist !== undefined
        ? params.birthIsBeforeChrist
        : existing.BirthIsBeforeChrist,
    mismatch: "birth_years_mismatch",
  });

  const birthPlace =
    params.birthPlace !== undefined
      ? params.birthPlace.trim()
      : existing.BirthPlace;
  const deathDate =
    params.deathDate !== undefined
      ? normalizeDeathDate(params.deathDate)
      : existing.DeathDate;
  const deathPlace =
    params.deathPlace !== undefined
      ? params.deathPlace.trim()
      : existing.DeathPlace;
  const residenceCountry =
    params.residenceCountry !== undefined
      ? isCountryCode(params.residenceCountry)
        ? params.residenceCountry
        : params.residenceCountry.trim()
      : existing.ResidenceCountry;
  const residenceCity =
    params.residenceCity !== undefined
      ? params.residenceCity.trim()
      : existing.ResidenceCity;
  const awards =
    params.awards !== undefined
      ? serializeAwardList(params.awards)
      : existing.Awards;
  const titles =
    params.titles !== undefined
      ? serializeTitleList(params.titles)
      : existing.Titles;
  const works =
    params.works !== undefined
      ? serializeCatalogWorks(normalizeCatalogWorks(params.works))
      : existing.Works;
  const relatedLinks =
    params.relatedLinksJson !== undefined
      ? params.relatedLinksJson
      : existing.RelatedLinks;
  const mythicTier =
    params.mythicTier !== undefined
      ? normalizeHonorTier(params.mythicTier)
      : normalizeHonorTier(existing.MythicTier);
  const birthCountry =
    params.birthCountry !== undefined
      ? params.birthCountry.trim()
      : existing.BirthCountry;
  const birthCity =
    params.birthCity !== undefined
      ? params.birthCity.trim()
      : existing.BirthCity;
  const deathCountry =
    params.deathCountry !== undefined
      ? params.deathCountry.trim()
      : existing.DeathCountry;
  const deathCity =
    params.deathCity !== undefined
      ? params.deathCity.trim()
      : existing.DeathCity;
  const residence = composeResidence({
    residenceCountry,
    residenceCity,
    birthPlace,
    residence:
      params.residence !== undefined
        ? params.residence.trim()
        : existing.Residence,
  });

  const death = resolveDeathCalendar({
    deathDate,
    hijri:
      params.deathYearHijri !== undefined
        ? params.deathYearHijri
        : existing.DeathYearHijri,
    beforeChrist:
      params.deathIsBeforeChrist !== undefined
        ? params.deathIsBeforeChrist
        : existing.DeathIsBeforeChrist,
    birthYear: birth.gy,
    birthBeforeChrist: birth.beforeChrist,
  });
  const core = {
    Name: names.name,
    NameFa: names.nameFa,
    NameEn: names.nameEn,
    NameOriginal: names.nameOriginal,
    PersonKind: personKind,
    Roles: rolesJson,
    Nationality: nationality,
    BirthYearGregorian: birth.gy,
    BirthYearJalali: birth.jy,
    BirthYearHijri: birth.hy,
    BirthIsBeforeChrist: birth.beforeChrist,
    BirthPlace: birthPlace,
    BirthCountry: birthCountry,
    BirthCity: birthCity,
    DeathDate: death.deathDate,
    DeathYearHijri: death.hijri,
    DeathIsBeforeChrist: death.beforeChrist,
    DeathPlace: deathPlace,
    DeathCountry: deathCountry,
    DeathCity: deathCity,
    ResidenceCountry: residenceCountry,
    ResidenceCity: residenceCity,
    Residence: residence,
    Awards: awards,
    Titles: titles,
    Works: works,
    RelatedLinks: relatedLinks,
    MythicTier: mythicTier,
    PhotoPath:
      params.photoPath !== undefined
        ? params.photoPath
        : existing.PhotoPath,
  };

  const coreChanged = CORE_PERSON_FIELDS.some(
    (field) => core[field] !== existing[field],
  );
  const isCreator = existing.OwnerUserID === actor;
  if (coreChanged && !isCreator && !params.adminForce) {
    throw new Error("shared_readonly");
  }

  let row: Person = existing;
  if (coreChanged) {
    const nameKeys = encodePersonKeys(core);
    const clash = await findPersonByKey(
      normalizeNameKey(core.Name),
      existing.PersonID,
    );
    if (clash) throw new Error("duplicate_name");
    const next = {
      ...core,
      NameKeys: nameKeys,
      ModifiedBy: actor,
      ModifiedDateTime: new Date().toISOString(),
    };
    await db
      .update(people)
      .set(next)
      .where(eq(people.PersonID, params.personID));
    row = { ...existing, ...next };
  }

  const personalChanged =
    params.notes !== undefined || params.userRating !== undefined;
  const data = personalChanged
    ? await setUserEntityData({
        userID: actor,
        kind: "person",
        entityID: existing.PersonID,
        notes: params.notes,
        userRating: params.userRating,
      })
    : userDataOrEmpty(
        await getUserEntityData(actor, "person", [existing.PersonID]),
        existing.PersonID,
      );
  return toPersonView(row, actor, data);
}

async function personUsedByOthers(
  actor: string,
  personID: string,
): Promise<boolean> {
  const hit = await db
    .select({ BookPersonID: bookPeople.BookPersonID })
    .from(bookPeople)
    .innerJoin(books, eq(books.BookID, bookPeople.BookID))
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(bookPeople.PersonID, personID),
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        ne(libraries.OwnerUserID, actor),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return Boolean(hit);
}

/** Creator-only; refused while other users' books still use the person. */
export async function softDeletePerson(
  ownerUserID: string,
  personID: string,
): Promise<void> {
  const existing = await db
    .select()
    .from(people)
    .where(and(eq(people.PersonID, personID), eq(people.IsActive, true)))
    .limit(1)
    .then((rows) => rows[0]);
  if (!existing) return;
  if (existing.OwnerUserID !== ownerUserID) throw new Error("shared_readonly");
  if (await personUsedByOthers(ownerUserID, personID)) {
    throw new Error("in_use_by_others");
  }
  await db
    .update(people)
    .set({
      IsActive: false,
      ModifiedBy: ownerUserID,
      ModifiedDateTime: new Date().toISOString(),
    })
    .where(eq(people.PersonID, personID));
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
  Publisher: string;
  Translator: string;
  Author: string;
  InReadingQueue: boolean;
  InPurchaseQueue: boolean;
};

export type PersonWorkLink = {
  BookID?: string;
  Title: string;
  Publisher: string;
  Translator: string;
};

export type PersonBookGroups = {
  libraryBooks: PersonBookLink[];
  readingQueueBooks: PersonBookLink[];
  purchaseQueueBooks: PersonBookLink[];
  allWorks: PersonWorkLink[];
};

/** Active person created by this user (the only one allowed to edit it). */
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

export async function canEditPerson(
  userID: string,
  personID: string,
): Promise<boolean> {
  return (await getOwnedPerson(userID, personID)) !== null;
}

export async function getSharedPerson(personID: string): Promise<Person | null> {
  return db
    .select()
    .from(people)
    .where(and(eq(people.PersonID, personID), eq(people.IsActive, true)))
    .limit(1)
    .then((rows) => rows[0] ?? null);
}

/** The viewer's own books that credit this shared person. */
export async function listBooksForPerson(
  viewerUserID: string,
  personID: string,
): Promise<PersonBookLink[]> {
  const person = await getSharedPerson(personID);
  if (!person) throw new Error("not_found");

  const ownerLibs = eq(libraries.OwnerUserID, viewerUserID);
  const activeBook = and(eq(books.IsActive, true), eq(libraries.IsActive, true));
  const personKeys = new Set(personNameKeys(person));

  const linked = await db
    .select({
      BookID: books.BookID,
      Title: books.Title,
      Author: books.Author,
      Publisher: books.Publisher,
      Translator: books.Translator,
      ISBN: books.ISBN,
      QueuePriority: books.QueuePriority,
      PurchaseQueuePriority: books.PurchaseQueuePriority,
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
      Publisher: books.Publisher,
      Translator: books.Translator,
      ISBN: books.ISBN,
      QueuePriority: books.QueuePriority,
      PurchaseQueuePriority: books.PurchaseQueuePriority,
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

  const seen = new Map<string, PersonBookLink>();
  const out: PersonBookLink[] = [];
  for (const row of [...linked, ...matched]) {
    const key = workIdentityKey({
      title: row.Title,
      author: row.Author,
      isbn: row.ISBN,
    });
    const existing = seen.get(key);
    if (existing) {
      existing.InReadingQueue =
        existing.InReadingQueue || row.QueuePriority !== null;
      existing.InPurchaseQueue =
        existing.InPurchaseQueue || row.PurchaseQueuePriority !== null;
      continue;
    }
    const item: PersonBookLink = {
      BookID: row.BookID,
      Title: row.Title,
      Publisher: row.Publisher ?? "",
      Translator: row.Translator ?? "",
      Author: row.Author ?? "",
      InReadingQueue: row.QueuePriority !== null,
      InPurchaseQueue: row.PurchaseQueuePriority !== null,
    };
    seen.set(key, item);
    out.push(item);
  }
  return out;
}

function workTitleKey(title: string): string {
  return title.trim().toLocaleLowerCase("fa");
}

/** Library, queue, and profile works for one person, including non-library titles. */
export async function listPersonBookGroups(
  viewerUserID: string,
  personID: string,
): Promise<PersonBookGroups> {
  const person = await getSharedPerson(personID);
  if (!person) throw new Error("not_found");
  const libraryBooks = await listBooksForPerson(viewerUserID, personID);
  const readingQueueBooks = libraryBooks.filter((book) => book.InReadingQueue);
  const purchaseQueueBooks = libraryBooks.filter((book) => book.InPurchaseQueue);
  const seenTitles = new Set(libraryBooks.map((book) => workTitleKey(book.Title)));
  const allWorks: PersonWorkLink[] = libraryBooks.map((book) => ({
    BookID: book.BookID,
    Title: book.Title,
    Publisher: book.Publisher,
    Translator: book.Translator,
  }));
  for (const work of parseCatalogWorks(person.Works)) {
    const key = workTitleKey(work.Title);
    if (!key || seenTitles.has(key)) continue;
    seenTitles.add(key);
    allWorks.push({
      Title: work.Title,
      Publisher: work.Publisher,
      Translator: work.Translator,
    });
  }
  return {
    libraryBooks,
    readingQueueBooks,
    purchaseQueueBooks,
    allWorks,
  };
}

export async function getPersonForUser(
  viewerUserID: string,
  personID: string,
): Promise<PersonDirectoryItem | null> {
  await ensureSharedDirectory();
  const row = await getSharedPerson(personID);
  if (!row) return null;
  const libraryBooks = await listBooksForPerson(viewerUserID, personID);
  const userData = await getUserEntityData(viewerUserID, "person", [personID]);
  return {
    ...toPersonView(row, viewerUserID, userDataOrEmpty(userData, personID)),
    BookCount: libraryBooks.length,
  };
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
  MythicTier: string;
  Notes: string;
  UserRating: number | null;
};

export async function listBookPeople(
  bookID: string,
  viewerUserID: string,
): Promise<BookPersonView[]> {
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
      MythicTier: people.MythicTier,
    })
    .from(bookPeople)
    .innerJoin(people, eq(people.PersonID, bookPeople.PersonID))
    .where(and(eq(bookPeople.BookID, bookID), eq(people.IsActive, true)))
    .orderBy(asc(bookPeople.SortOrder), asc(people.Name));

  const userData = await getUserEntityData(
    viewerUserID,
    "person",
    rows.map((r) => r.PersonID),
  );

  return rows.map((r) => {
    const data = userDataOrEmpty(userData, r.PersonID);
    return {
      BookPersonID: r.BookPersonID,
      Role: r.Role,
      PersonID: r.PersonID,
      Name: r.Name,
      NameFa: r.NameFa ?? "",
      NameEn: r.NameEn ?? "",
      NameOriginal: r.NameOriginal ?? "",
      PersonKind: r.PersonKind,
      PhotoPath: r.PhotoPath ?? null,
      MythicTier: r.MythicTier ?? "",
      Notes: data.Notes,
      UserRating: data.UserRating,
    };
  });
}
