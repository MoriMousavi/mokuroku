import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { PERSON_KINDS } from "@/lib/db/schema";
import { isCountryCode } from "@/lib/catalogs/countries";
import { isValidHijriYear } from "@/lib/dates/hijri";
import {
  isValidGregorianYear,
  isValidJalaliYear,
  yearsCompatible,
} from "@/lib/dates/jalali";
import {
  assertDeathOrder,
  personYearFacts,
  getPersonForUser,
  softDeletePerson,
  updatePerson,
} from "@/lib/people";
import { isAdminUser } from "@/lib/admin";
import { submitCatalogChange } from "@/lib/catalog-approvals";
import { catalogWorkSchema } from "@/lib/catalogs/catalog-works";
import { bumpPlaceUsage } from "@/lib/place-usage";

type RouteContext = { params: Promise<{ personId: string }> };

const patchSchema = z
  .object({
    name: z.string().min(1).max(300).optional(),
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
    userRating: z.number().min(0).max(10).nullable().optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.nameFa !== undefined ||
      v.nameEn !== undefined ||
      v.nameOriginal !== undefined ||
      v.personKind !== undefined ||
      v.roles !== undefined ||
      v.nationality !== undefined ||
      v.birthYearGregorian !== undefined ||
      v.birthYearJalali !== undefined ||
      v.birthYearHijri !== undefined ||
      v.birthIsBeforeChrist !== undefined ||
      v.deathYearHijri !== undefined ||
      v.deathIsBeforeChrist !== undefined ||
      v.birthPlace !== undefined ||
      v.deathDate !== undefined ||
      v.deathPlace !== undefined ||
      v.residenceCountry !== undefined ||
      v.residenceCity !== undefined ||
      v.residence !== undefined ||
      v.awards !== undefined ||
      v.titles !== undefined ||
      v.works !== undefined ||
      v.relatedLinksJson !== undefined ||
      v.mythicTier !== undefined ||
      v.birthCountry !== undefined ||
      v.birthCity !== undefined ||
      v.deathCountry !== undefined ||
      v.deathCity !== undefined ||
      v.notes !== undefined ||
      v.userRating !== undefined,
    { message: "empty" },
  )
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
      v.birthYearGregorian !== undefined &&
      v.birthYearJalali !== undefined &&
      v.birthYearHijri !== undefined &&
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

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { personId } = await context.params;
  try {
    const person = await getPersonForUser(session.user.id, personId);
    if (!person) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const isAdmin = await isAdminUser(session.user.id);
    return NextResponse.json({ ok: true, person, isAdmin });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "load_failed" }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { personId } = await context.params;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message;
    if (
      msg === "invalid_birth_year" ||
      msg === "birth_years_mismatch" ||
      msg === "invalid_nationality" ||
      msg === "empty"
    ) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const existingYears = await personYearFacts(personId);
    if (existingYears) {
      assertDeathOrder({
        birthYear:
          parsed.data.birthYearGregorian !== undefined
            ? parsed.data.birthYearGregorian
            : existingYears.BirthYearGregorian,
        birthBeforeChrist:
          parsed.data.birthIsBeforeChrist !== undefined
            ? parsed.data.birthIsBeforeChrist === true
            : existingYears.BirthIsBeforeChrist === true,
        deathDate:
          parsed.data.deathDate !== undefined
            ? parsed.data.deathDate
            : (existingYears.DeathDate ?? ""),
        deathBeforeChrist:
          parsed.data.deathIsBeforeChrist !== undefined
            ? parsed.data.deathIsBeforeChrist === true
            : existingYears.DeathIsBeforeChrist === true,
      });
    }
    const admin = await isAdminUser(session.user.id);
    const coreKeys = [
      "name","nameFa","nameEn","roles","nationality","birthYearGregorian","birthYearJalali","birthYearHijri","birthIsBeforeChrist",
      "birthPlace","deathDate","deathYearHijri","deathIsBeforeChrist","deathPlace","residenceCountry","residenceCity","residence",
      "awards","titles","works","relatedLinksJson","mythicTier","birthCountry","birthCity",
      "deathCountry","deathCity",
    ] as const;
    const hasCore = coreKeys.some((k) => (parsed.data as Record<string, unknown>)[k] !== undefined);
    if (!admin && hasCore) {
      const queued = await submitCatalogChange({
        actorUserID: session.user.id,
        entityKind: "person",
        entityID: personId,
        action: "update",
        payload: parsed.data as Record<string, unknown>,
      });
      if (queued.queued) {
        // Still allow personal notes/rating immediately
        if (parsed.data.notes !== undefined || parsed.data.userRating !== undefined) {
          await updatePerson({
            ownerUserID: session.user.id,
            personID: personId,
            notes: parsed.data.notes,
            userRating: parsed.data.userRating,
          });
        }
        return NextResponse.json({ ok: true, queued: true, ChangeRequestID: queued.ChangeRequestID });
      }
    }
    const person = await updatePerson({
      ownerUserID: session.user.id,
      personID: personId,
      adminForce: admin,
      name: parsed.data.name,
      nameFa: parsed.data.nameFa,
      nameEn: parsed.data.nameEn,
      nameOriginal: parsed.data.nameOriginal,
      personKind: parsed.data.personKind,
      roles: parsed.data.roles,
      nationality: parsed.data.nationality,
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
      notes: parsed.data.notes,
      userRating: parsed.data.userRating,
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
    return NextResponse.json({ ok: true, person });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message === "shared_readonly") {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    if (message === "duplicate_name") {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    if (
      message === "name_required" ||
      message === "invalid_birth_year" ||
      message === "birth_years_mismatch" ||
      message === "invalid_death_date" ||
      message === "death_before_birth"
    ) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { personId } = await context.params;

  try {
    await softDeletePerson(session.user.id, personId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "delete_failed";
    if (message === "shared_readonly") {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    if (message === "in_use_by_others") {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
}
