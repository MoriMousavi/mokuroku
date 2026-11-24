import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { createBookList, listBookLists } from "@/lib/lists";

const createSchema = z.object({
  libraryID: z.string().uuid(),
  name: z.string().min(1).max(120),
  listKind: z.string().max(40).optional(),
});

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const libraryId = url.searchParams.get("libraryId")?.trim();
  if (!libraryId) {
    return NextResponse.json({ error: "library_required" }, { status: 400 });
  }

  try {
    const lists = await listBookLists(session.user.id, libraryId);
    return NextResponse.json({ ok: true, lists });
  } catch (err) {
    const message = err instanceof Error ? err.message : "list_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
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
    const list = await createBookList({
      ownerUserID: session.user.id,
      libraryID: parsed.data.libraryID,
      name: parsed.data.name,
      listKind: parsed.data.listKind,
    });
    return NextResponse.json({ ok: true, list });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message === "name_required") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}