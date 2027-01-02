import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { PERSON_KINDS } from "@/lib/db/schema";
import { DEFAULT_NATIONALITY, isCountryCode } from "@/lib/catalogs/countries";
import { isValidHijriYear } from "@/lib/dates/hijri";
import {
  isValidGregorianYear,
  isValidJalaliYear,
  yearsCompatible,
} from "@/lib/dates/jalali";
import {
  assertDeathOrder,
  canEditPerson,
  ensurePersonByNameDetailed,
  isPersonKind,
  listPeopleForUser,
  updatePerson,
} from "@/lib/people";
import { isAdminUser, ensureAdminBootstrap } from "@/lib/admin";
import { submitCatalogChange } from "@/lib/catalog-approvals";
import { catalogWorkSchema } from "@/lib/catalogs/catalog-works";
import { bumpPlaceUsage } from "@/lib/place-usage";

const createSchema = z
  .object({
    name: z.string().min(1).max(300),
    nameFa: z.string().max(300).optional(),
    nameEn: z.string().max(300).optional(),
    nameOriginal: z.string().max(300).optional(),
    personKind: z.enum(PERSON_KINDS).optional(),
    roles: z.array(z.enum(PERSON_KINDS)).max(10).optional(),
    nationality: z.string().max(8).optional(),
    birthYearGregorian: z.number().int().nullable().optional(),
    birthYearJalali: z.number().int().nullable().optional(),
    birthYearHijri: z.number().int().nullable().optional(),
    birthIsBeforeChrist: z.boolean().optional(),
    birthPlace: z.string().max(300).optional(),
    deathDate: z.string().max(32).optional(),
    deathYearHijri: z.number().int().nullable().optional(),
    deathIsBeforeChrist: z.boolean().optional(),
    deathPlace: z.string().max(300).optional(),
    residenceCountry: z.string().max(8).optional(),
    residenceCity: z.string().max(120).optional(),
    residence: z.string().max(300).optional(),
    awards: z.array(z.string().max(200)).max(40).optional(),
    titles: z.array(z.string().max(200)).max(40).optional(),
    works: z.array(catalogWorkSchema).max(80).optional(),
    relatedLinksJson: z.string().max(8000).optional(),
    mythicTier: z.string().max(20).optional(),
    birthCountry: z.string().max(8).optional(),
    birthCity: z.string().max(120).optional(),
    deathCountry: z.string().max(8).optional(),
    deathCity: z.string().max(120).optional(),
    notes: z.string().max(2000).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.nationality !== undefined && !isCountryCode(v.nationality)) {
      ctx.addIssue({
        code: "custom",
        message: "invalid_nationality",
        path: ["nationality"],
      });
    }
    if (v.birthIsBeforeChrist) {
      if (
        v.birthYearGregorian != null &&
        !isValidGregorianYear(v.birthYearGregorian)
      ) {
        ctx.addIssue({
          code: "custom",
          message: "invalid_birth_year",
          path: ["birthYearGregorian"],
        });
      }
      return;
    }
    if (
      v.birthYearGregorian != null &&
      !isValidGregorianYear(v.birthYearGregorian)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "invalid_birth_year",
        path: ["birthYearGregorian"],
      });
    }
    if (
      v.birthYearJalali != null &&
      !isValidJalaliYear(v.birthYearJalali)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "invalid_birth_year",
        path: ["birthYearJalali"],
      });
    }
    if (v.birthYearHijri != null && !isValidHijriYear(v.birthYearHijri)) {
      ctx.addIssue({
        code: "custom",
        message: "invalid_birth_year",
        path: ["birthYearHijri"],
      });
    }
    if (
      !yearsCompatible(
        v.birthYearGregorian,
        v.birthYearJalali,
        v.birthYearHijri,
      )
    ) {
      ctx.addIssue({
        code: "custom",
        message: "birth_years_mismatch",
        path: ["birthYearJalali"],
      });
    }
  });

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const kindRaw = url.searchParams.get("kind");
  const query = url.searchParams.get("q") ?? undefined;
  const sortRaw = url.searchParams.get("sort") ?? "random";
  const sort =
    sortRaw === "name" ||
    sortRaw === "country" ||
    sortRaw === "rating" ||
    sortRaw === "books" ||
    sortRaw === "random"
      ? sortRaw
      : "random";
  const roles = (url.searchParams.get("roles") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part): part is (typeof PERSON_KINDS)[number] =>
      (PERSON_KINDS as readonly string[]).includes(part),
    );
  const tiers = (url.searchParams.get("tiers") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(
      (part): part is "gold" | "silver" | "bronze" =>
        part === "gold" || part === "silver" || part === "bronze",
    );
  const awards = (url.searchParams.get("awards") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const scores = (url.searchParams.get("scores") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const ratingParam = url.searchParams.get("ratingAbove");
  const ratingAboveRaw =
    ratingParam == null || ratingParam.trim() === ""
      ? Number.NaN
      : Number(ratingParam);
  const ratingAbove = Number.isFinite(ratingAboveRaw)
    ? ratingAboveRaw
    : undefined;
  const seedRaw = Number(url.searchParams.get("seed") ?? "");
  const seed = Number.isFinite(seedRaw) ? seedRaw : undefined;
  const page = Math.max(Number(url.searchParams.get("page") ?? "1") || 1, 1);
  const rawSize = Number(url.searchParams.get("pageSize") ?? "20");
  const pageSize =
    rawSize === 0 ? 0 : Math.min(Math.max(rawSize || 20, 1), 500);

  const kind = kindRaw && isPersonKind(kindRaw) ? kindRaw : undefined;

  try {
    await ensureAdminBootstrap().catch(() => undefined);
    const { items: people, total } = await listPeopleForUser(session.user.id, {
      kind,
      roles,
      tiers,
      awards,
      ratingAbove,
      scores,
      query,
      sort,
      seed,
      page,
      pageSize,
    });
    return NextResponse.json({ ok: true, people, total, page, pageSize });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message;
    if (
      msg === "invalid_birth_year" ||
      msg === "birth_years_mismatch" ||
      msg === "invalid_nationality"
    ) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    assertDeathOrder({
      birthYear: parsed.data.birthYearGregorian ?? null,
      birthBeforeChrist: parsed.data.birthIsBeforeChrist === true,
      deathDate: parsed.data.deathDate ?? "",
      deathBeforeChrist: parsed.data.deathIsBeforeChrist === true,
    });
    const admin = await isAdminUser(session.user.id);
    if (!admin) {
      const queued = await submitCatalogChange({
        actorUserID: session.user.id,
        entityKind: "person",
        action: "create",
        payload: parsed.data as Record<string, unknown>,
      });
      if (queued.queued) {
        return NextResponse.json({ ok: true, queued: true, ChangeRequestID: queued.ChangeRequestID });
      }
    }
    const { person: matched, created } = await ensurePersonByNameDetailed({
      actorUserID: session.user.id,
      name: parsed.data.name,
      personKind:
        parsed.data.roles?.[0] ?? parsed.data.personKind ?? "author",
      core: parsed.data as never,
    });

    // A person someone else already defined is reused as-is. Core fields,
    // including the profile book list, are written by the creator or an admin.
    // Everyone else only stores their own notes.
    const isCreator = await canEditPerson(session.user.id, matched.PersonID);
    const person = await updatePerson({
      ownerUserID: session.user.id,
      personID: matched.PersonID,
      adminForce: admin,
      ...(created || isCreator || admin
        ? {
            name: parsed.data.name,
            nameFa: parsed.data.nameFa ?? parsed.data.name,
            nameEn: parsed.data.nameEn,
            nameOriginal: parsed.data.nameOriginal,
            personKind: parsed.data.personKind,
            roles: parsed.data.roles,
            nationality: parsed.data.nationality ?? DEFAULT_NATIONALITY,
            birthYearGregorian: parsed.data.birthYearGregorian,
            birthYearJalali: parsed.data.birthYearJalali,
            birthYearHijri: parsed.data.birthYearHijri,
            birthIsBeforeChrist: parsed.data.birthIsBeforeChrist,
            deathYearHijri: parsed.data.deathYearHijri,
            deathIsBeforeChrist: parsed.data.deathIsBeforeChrist,
            birthPlace: parsed.data.birthPlace,
            deathDate: parsed.data.deathDate,
            deathPlace: parsed.data.deathPlace,
            residenceCountry: parsed.data.residenceCountry,
            residenceCity: parsed.data.residenceCity,
            residence: parsed.data.residence,
            awards: parsed.data.awards,
            titles: parsed.data.titles,
            works: parsed.data.works,
            relatedLinksJson: parsed.data.relatedLinksJson,
            mythicTier: parsed.data.mythicTier,
            birthCountry: parsed.data.birthCountry,
            birthCity: parsed.data.birthCity,
            deathCountry: parsed.data.deathCountry,
            deathCity: parsed.data.deathCity,
          }
        : {}),
      notes: parsed.data.notes,
    });
    for (const code of [
      parsed.data.nationality,
      parsed.data.birthCountry,
      parsed.data.residenceCountry,
      parsed.data.deathCountry,
    ]) {
      if (code) await bumpPlaceUsage("country", code);
    }
    for (const city of [
      parsed.data.birthCity,
      parsed.data.residenceCity,
      parsed.data.deathCity,
    ]) {
      if (city) await bumpPlaceUsage("city", city);
    }

    return NextResponse.json({ ok: true, person, existing: !created });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (
      message === "name_required" ||
      message === "not_found" ||
      message === "invalid_birth_year" ||
      message === "birth_years_mismatch" ||
      message === "invalid_death_date" ||
      message === "death_before_birth"
    ) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    if (message === "duplicate_name") {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}
