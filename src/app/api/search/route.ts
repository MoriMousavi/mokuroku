import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { searchBooks } from "@/lib/books";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const libraryId = url.searchParams.get("libraryId") ?? undefined;
  const allLibraries = url.searchParams.get("all") === "1";
  const limitRaw = Number(url.searchParams.get("limit") ?? "12");
  const limit = Number.isFinite(limitRaw) ? limitRaw : 12;

  if (q.length < 1) {
    return NextResponse.json({ ok: true, results: [] });
  }

  if (!allLibraries && !libraryId) {
    return NextResponse.json({ error: "library_required" }, { status: 400 });
  }

  try {
    const results = await searchBooks({
      ownerUserID: session.user.id,
      query: q,
      libraryID: libraryId,
      allLibraries,
      limit,
    });
    return NextResponse.json({ ok: true, results });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "search_failed" }, { status: 500 });
  }
}
