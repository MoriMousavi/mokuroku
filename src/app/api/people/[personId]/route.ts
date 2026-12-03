import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { PERSON_KINDS } from "@/lib/db/schema";
import { isCountryCode } from "@/lib/catalogs/countries";
import {
  birthYearsCompatible,
  isValidGregorianYear,
  isValidJalaliYear,
} from "@/lib/dates/jalali";
import { softDeletePerson, updatePerson } from "@/lib/people";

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
    birthPlace: z.string().max(300).optional(),
    deathDate: z.string().max(32).optional(),
    deathPlace: z.string().max(300).optional(),
    residenceCountry: z.string().max(8).optional(),
    residenceCity: z.string().max(120).optional(),
    residence: z.string().max(300).optional(),
    awards: z.array(z.string().max(200)).max(40).optional(),
    titles: z.array(z.string().max(200)).max(40).optional(),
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
      v.birthPlace !== undefined ||
      v.deathDate !== undefined ||
      v.deathPlace !== undefined ||
      v.residenceCountry !== undefined ||
      v.residenceCity !== undefined ||
      v.residence !== undefined ||
      v.awards !== undefined ||
      v.titles !== undefined ||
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
    if (
      v.birthYearGregorian !== undefined &&
      v.birthYearJalali !== undefined &&
      !birthYearsCompatible(v.birthYearGregorian, v.birthYearJalali)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "birth_years_mismatch",
        path: ["birthYearJalali"],
      });
    }
  });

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
    const person = await updatePerson({
      ownerUserID: session.user.id,
      personID: personId,
      name: parsed.data.name,
      nameFa: parsed.data.nameFa,
      nameEn: parsed.data.nameEn,
      nameOriginal: parsed.data.nameOriginal,
      personKind: parsed.data.personKind,
      roles: parsed.data.roles,
      nationality: parsed.data.nationality,
      birthYearGregorian: parsed.data.birthYearGregorian,
      birthYearJalali: parsed.data.birthYearJalali,
      birthPlace: parsed.data.birthPlace,
      deathDate: parsed.data.deathDate,
      deathPlace: parsed.data.deathPlace,
      residenceCountry: parsed.data.residenceCountry,
      residenceCity: parsed.data.residenceCity,
      residence: parsed.data.residence,
      awards: parsed.data.awards,
      titles: parsed.data.titles,
      notes: parsed.data.notes,
      userRating: parsed.data.userRating,
    });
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
      message === "invalid_death_date"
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
