import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { PERSON_KINDS } from "@/lib/db/schema";
import { softDeletePerson, updatePerson } from "@/lib/people";

type RouteContext = { params: Promise<{ personId: string }> };

const patchSchema = z
  .object({
    name: z.string().min(1).max(300).optional(),
    nameFa: z.string().max(300).optional(),
    nameEn: z.string().max(300).optional(),
    nameOriginal: z.string().max(300).optional(),
    personKind: z.enum(PERSON_KINDS).optional(),
    notes: z.string().max(2000).optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.nameFa !== undefined ||
      v.nameEn !== undefined ||
      v.nameOriginal !== undefined ||
      v.personKind !== undefined ||
      v.notes !== undefined,
    { message: "empty" },
  );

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
      notes: parsed.data.notes,
    });
    return NextResponse.json({ ok: true, person });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message === "name_required") {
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
    console.error(err);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
}