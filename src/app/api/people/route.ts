import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { PERSON_KINDS } from "@/lib/db/schema";
import { DEFAULT_NATIONALITY, isCountryCode } from "@/lib/catalogs/countries";
import {
  birthYearsCompatible,
  isValidGregorianYear,
  isValidJalaliYear,
} from "@/lib/dates/jalali";
import {
  canEditPerson,
  ensurePersonByNameDetailed,
  isPersonKind,
  listPeopleForUser,
  updatePerson,
} from "@/lib/people";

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
    residence: z.string().max(300).optional(),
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
      !birthYearsCompatible(v.birthYearGregorian, v.birthYearJalali)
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

  const kind = kindRaw && isPersonKind(kindRaw) ? kindRaw : undefined;

  try {
    const people = await listPeopleForUser(session.user.id, { kind, query });
    return NextResponse.json({ ok: true, people });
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
    const { person: matched, created } = await ensurePersonByNameDetailed({
      actorUserID: session.user.id,
      name: parsed.data.name,
      personKind:
        parsed.data.roles?.[0] ?? parsed.data.personKind ?? "author",
    });

    // A person someone else already defined is reused as-is; only this
    // user's own notes are stored (shared fields belong to the creator).
    const isCreator = await canEditPerson(session.user.id, matched.PersonID);
    const person = await updatePerson({
      ownerUserID: session.user.id,
      personID: matched.PersonID,
      ...(created || isCreator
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
            residence: parsed.data.residence,
          }
        : {}),
      notes: parsed.data.notes,
    });

    return NextResponse.json({ ok: true, person, existing: !created });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (
      message === "name_required" ||
      message === "not_found" ||
      message === "invalid_birth_year" ||
      message === "birth_years_mismatch"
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
