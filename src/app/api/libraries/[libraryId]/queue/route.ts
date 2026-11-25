import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  listPurchaseQueue,
  listReadingQueue,
  reorderQueue,
} from "@/lib/books";
import { getOwnedLibrary } from "@/lib/libraries";

type RouteContext = { params: Promise<{ libraryId: string }> };

const patchSchema = z.object({
  kind: z.enum(["reading", "purchase"]),
  order: z.array(z.string().uuid()).min(0),
});

export async function GET(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { libraryId } = await context.params;
  const library = await getOwnedLibrary(session.user.id, libraryId);
  if (!library) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") === "purchase" ? "purchase" : "reading";
  const items =
    kind === "purchase"
      ? await listPurchaseQueue(libraryId)
      : await listReadingQueue(libraryId);
  return NextResponse.json({ ok: true, kind, items });
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { libraryId } = await context.params;
  const library = await getOwnedLibrary(session.user.id, libraryId);
  if (!library) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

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
    await reorderQueue({
      libraryID: libraryId,
      actorUserID: session.user.id,
      kind: parsed.data.kind,
      orderedBookIDs: parsed.data.order,
    });
    const items =
      parsed.data.kind === "purchase"
        ? await listPurchaseQueue(libraryId)
        : await listReadingQueue(libraryId);
    return NextResponse.json({
      ok: true,
      kind: parsed.data.kind,
      items,
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "reorder_failed" }, { status: 500 });
  }
}