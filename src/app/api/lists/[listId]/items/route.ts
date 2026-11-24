import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { addBookToList, listItemsInList } from "@/lib/lists";

type RouteContext = { params: Promise<{ listId: string }> };

const createSchema = z.object({
  bookID: z.string().uuid(),
  note: z.string().max(2000).optional(),
});

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { listId } = await context.params;

  try {
    const items = await listItemsInList({
      ownerUserID: session.user.id,
      listID: listId,
    });
    return NextResponse.json({ ok: true, items });
  } catch (err) {
    const message = err instanceof Error ? err.message : "list_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { listId } = await context.params;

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
    const item = await addBookToList({
      ownerUserID: session.user.id,
      listID: listId,
      bookID: parsed.data.bookID,
      note: parsed.data.note,
    });
    return NextResponse.json({ ok: true, item });
  } catch (err) {
    const message = err instanceof Error ? err.message : "add_failed";
    if (message === "not_found" || message === "invalid_book") {
      return NextResponse.json(
        { error: message },
        { status: message === "not_found" ? 404 : 400 },
      );
    }
    console.error(err);
    return NextResponse.json({ error: "add_failed" }, { status: 500 });
  }
}