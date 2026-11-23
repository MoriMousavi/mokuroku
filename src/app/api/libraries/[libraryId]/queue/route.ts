import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listReadingQueue } from "@/lib/books";
import { getOwnedLibrary } from "@/lib/libraries";

type RouteContext = { params: Promise<{ libraryId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { libraryId } = await context.params;
  const library = await getOwnedLibrary(session.user.id, libraryId);
  if (!library) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const items = await listReadingQueue(libraryId);
  return NextResponse.json({ ok: true, items });
}
