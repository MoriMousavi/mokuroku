import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import { listBooksForGenre } from "@/lib/genres";

type RouteContext = { params: Promise<{ genreId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  await ensureAdminBootstrap().catch(() => undefined);
  if (!(await isAdminUser(session.user.id))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { genreId } = await context.params;
  try {
    const books = await listBooksForGenre(session.user.id, genreId);
    return NextResponse.json({ ok: true, books });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}
