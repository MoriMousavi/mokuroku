import { NextResponse } from "next/server";
import { z } from "zod";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import { db } from "@/lib/db";
import { people } from "@/lib/db/schema";
import { updatePerson } from "@/lib/people";
import {
  gregorianYearToJalaliYear,
  isValidGregorianYear,
} from "@/lib/dates/jalali";
import { normalizeDeathDate } from "@/lib/catalogs/person-fields";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  await ensureAdminBootstrap().catch(() => undefined);
  if (!(await isAdminUser(session.user.id))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const rows = await db
    .select({
      PersonID: people.PersonID,
      Name: people.Name,
      BirthYearGregorian: people.BirthYearGregorian,
      DeathDate: people.DeathDate,
    })
    .from(people)
    .where(
      and(
        eq(people.IsActive, true),
        or(eq(people.DeathDate, ""), sql`${people.DeathDate} is null`),
      ),
    )
    .orderBy(asc(people.Name))
    .limit(200);
  return NextResponse.json({ ok: true, people: rows });
}

const bodySchema = z.object({
  updates: z
    .array(
      z.object({
        personID: z.string().min(1),
        deathYearGregorian: z.number().int().min(1).max(9999),
      }),
    )
    .max(200),
});

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!(await isAdminUser(session.user.id))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  let saved = 0;
  for (const item of parsed.data.updates) {
    if (!isValidGregorianYear(item.deathYearGregorian)) continue;
    await updatePerson({
      ownerUserID: session.user.id,
      personID: item.personID,
      adminForce: true,
      deathDate: normalizeDeathDate(String(item.deathYearGregorian)),
    });
    saved += 1;
    void gregorianYearToJalaliYear;
  }
  return NextResponse.json({ ok: true, saved });
}
