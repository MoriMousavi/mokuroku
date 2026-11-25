import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listBooksForPublisher } from "@/lib/publishers";

type RouteContext = { params: Promise<{ publisherId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { publisherId } = await context.params;

  try {
    const books = await listBooksForPublisher(session.user.id, publisherId);
    return NextResponse.json({ ok: true, books });
  } catch (err) {
    const message = err instanceof Error ? err.message : "load_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    console.error(err);
    return NextResponse.json({ error: "load_failed" }, { status: 500 });
  }
}