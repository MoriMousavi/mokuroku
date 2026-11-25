import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { PERSON_KINDS } from "@/lib/db/schema";
import {
  ensurePersonByName,
  isPersonKind,
  listPeopleForUser,
  updatePerson,
} from "@/lib/people";

const createSchema = z.object({
  name: z.string().min(1).max(300),
  nameFa: z.string().max(300).optional(),
  nameEn: z.string().max(300).optional(),
  nameOriginal: z.string().max(300).optional(),
  personKind: z.enum(PERSON_KINDS).optional(),
  notes: z.string().max(2000).optional(),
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
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    // Reuse existing person when the name already matches (normalized).
    let person = await ensurePersonByName({
      ownerUserID: session.user.id,
      name: parsed.data.name,
      personKind: parsed.data.personKind,
    });

    const hasExtra =
      parsed.data.nameFa !== undefined ||
      parsed.data.nameEn !== undefined ||
      parsed.data.nameOriginal !== undefined ||
      parsed.data.notes !== undefined ||
      parsed.data.personKind !== undefined;

    if (hasExtra) {
      person = await updatePerson({
        ownerUserID: session.user.id,
        personID: person.PersonID,
        nameFa: parsed.data.nameFa,
        nameEn: parsed.data.nameEn,
        nameOriginal: parsed.data.nameOriginal,
        personKind: parsed.data.personKind,
        notes: parsed.data.notes,
      });
    }

    return NextResponse.json({ ok: true, person });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (message === "name_required" || message === "not_found") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}
