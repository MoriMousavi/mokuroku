import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { purgeDeletedBook } from "@/lib/books";

type RouteContext = { params: Promise<{ bookId: string }> };

export async function DELETE(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { bookId } = await context.params;
  try {
    await purgeDeletedBook(session.user.id, bookId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "delete_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    console.error(err);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
}
