import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listPersonBookGroups } from "@/lib/people";

type RouteContext = { params: Promise<{ personId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { personId } = await context.params;

  try {
    const groups = await listPersonBookGroups(session.user.id, personId);
    return NextResponse.json({
      ok: true,
      books: groups.libraryBooks,
      libraryBooks: groups.libraryBooks,
      readingQueueBooks: groups.readingQueueBooks,
      purchaseQueueBooks: groups.purchaseQueueBooks,
      allWorks: groups.allWorks,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "load_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    console.error(err);
    return NextResponse.json({ error: "load_failed" }, { status: 500 });
  }
}