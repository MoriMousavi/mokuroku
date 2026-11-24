import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  getBookDetailForUser,
  getOwnedBookForUser,
  updateBookReading,
} from "@/lib/books";
import { BOOK_READING_STATUSES } from "@/lib/db/schema";

type RouteContext = { params: Promise<{ bookId: string }> };

const bodySchema = z
  .object({
    readingStatus: z.enum(BOOK_READING_STATUSES).optional(),
    queue: z.enum(["add", "remove", "up", "down"]).optional(),
  })
  .refine((v) => v.readingStatus !== undefined || v.queue !== undefined, {
    message: "empty",
  });

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { bookId } = await context.params;
  const book = await getBookDetailForUser(session.user.id, bookId);
  if (!book) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, book });
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { bookId } = await context.params;
  const owned = await getOwnedBookForUser(session.user.id, bookId);
  if (!owned) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const book = await updateBookReading({
      bookID: bookId,
      actorUserID: session.user.id,
      readingStatus: parsed.data.readingStatus,
      queue: parsed.data.queue,
    });
    return NextResponse.json({
      ok: true,
      book: {
        BookID: book.BookID,
        Title: book.Title,
        Author: book.Author,
        ReadingStatus: book.ReadingStatus,
        QueuePriority: book.QueuePriority,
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
