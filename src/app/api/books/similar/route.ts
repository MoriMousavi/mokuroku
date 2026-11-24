import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { findSimilarBooks } from "@/lib/books";
import { getOwnedLibrary } from "@/lib/libraries";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const libraryID = (searchParams.get("libraryId") ?? "").trim();
  const title = (searchParams.get("title") ?? "").trim();
  const author = (searchParams.get("author") ?? "").trim();
  const isbn = (searchParams.get("isbn") ?? "").trim();

  if (!libraryID) {
    return NextResponse.json({ error: "library_required" }, { status: 400 });
  }

  const library = await getOwnedLibrary(session.user.id, libraryID);
  if (!library) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const items = await findSimilarBooks({
    libraryID,
    title,
    author: author || undefined,
    isbn: isbn || undefined,
  });

  return NextResponse.json({ ok: true, items });
}
