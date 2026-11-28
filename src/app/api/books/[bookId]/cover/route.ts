import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getOwnedBookForUser, updateBookCover } from "@/lib/books";
import { saveCoverBuffer } from "@/lib/covers";

type RouteContext = { params: Promise<{ bookId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { bookId } = await context.params;
  const owned = await getOwnedBookForUser(session.user.id, bookId);
  if (!owned) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file_required" }, { status: 400 });
  }

  const mimeType = file.type || "image/jpeg";
  const buffer = Buffer.from(await file.arrayBuffer());

  let coverPath: string;
  try {
    coverPath = (
      await saveCoverBuffer({
        buffer,
        mimeType,
        ownerUserID: session.user.id,
      })
    ).CoverPath;
  } catch (err) {
    const message = err instanceof Error ? err.message : "invalid_image";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    const book = await updateBookCover({
      bookID: bookId,
      actorUserID: session.user.id,
      coverPath,
    });
    return NextResponse.json({
      ok: true,
      coverPath,
      book: {
        BookID: book.BookID,
        Title: book.Title,
        CoverPath: book.CoverPath,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}