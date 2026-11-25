import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { createBook } from "@/lib/books";
import { BOOK_READING_STATUSES, BOOK_WORK_KINDS } from "@/lib/db/schema";
import { getOwnedLibrary } from "@/lib/libraries";
import { takeToken } from "@/lib/rate-limit";

const bodySchema = z.object({
  libraryID: z.string().uuid(),
  title: z.string().min(1).max(300),
  titleFa: z.string().max(300).optional(),
  titleEn: z.string().max(300).optional(),
  titleOriginal: z.string().max(300).optional(),
  author: z.string().max(300).optional(),
  publisher: z.string().max(300).optional(),
  translator: z.string().max(300).optional(),
  isbn: z.string().max(32).optional(),
  publishYear: z.string().max(12).optional(),
  language: z.string().max(16).optional(),
  originalLanguage: z.string().max(16).optional(),
  sourceLanguage: z.string().max(16).optional(),
  isTranslation: z.boolean().optional(),
  editionNote: z.string().max(300).optional(),
  description: z.string().max(4000).optional(),
  workKind: z.enum(BOOK_WORK_KINDS).optional(),
  characters: z.string().max(8000).optional(),
  plotSummary: z.string().max(8000).optional(),
  readerTakeaways: z.string().max(8000).optional(),
  coverPath: z.string().max(200).nullable().optional(),
  enrichmentSource: z.string().max(120).optional(),
  shelfID: z.string().uuid().nullable().optional(),
  readingStatus: z.enum(BOOK_READING_STATUSES).optional(),
  addToQueue: z.boolean().optional(),
  addToPurchaseQueue: z.boolean().optional(),
  placements: z
    .array(
      z.object({
        libraryID: z.string().uuid(),
        shelfID: z.string().uuid().nullable().optional(),
        schemeID: z.string().uuid().nullable().optional(),
      }),
    )
    .optional(),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const limited = takeToken(
    `book-create:${session.user.id}`,
    40,
    15 * 60 * 1000,
  );
  if (!limited.ok) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSec: limited.retryAfterSec },
      { status: 429 },
    );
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

  const library = await getOwnedLibrary(
    session.user.id,
    parsed.data.libraryID,
  );
  if (!library) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  try {
    const book = await createBook({
      libraryID: parsed.data.libraryID,
      actorUserID: session.user.id,
      title: parsed.data.title,
      titleFa: parsed.data.titleFa,
      titleEn: parsed.data.titleEn,
      titleOriginal: parsed.data.titleOriginal,
      author: parsed.data.author,
      publisher: parsed.data.publisher,
      translator: parsed.data.translator,
      isbn: parsed.data.isbn,
      publishYear: parsed.data.publishYear,
      language: parsed.data.language,
      originalLanguage: parsed.data.originalLanguage,
      sourceLanguage: parsed.data.sourceLanguage,
      isTranslation: parsed.data.isTranslation,
      editionNote: parsed.data.editionNote,
      description: parsed.data.description,
      workKind: parsed.data.workKind,
      characters: parsed.data.characters,
      plotSummary: parsed.data.plotSummary,
      readerTakeaways: parsed.data.readerTakeaways,
      coverPath: parsed.data.coverPath,
      enrichmentSource: parsed.data.enrichmentSource,
      shelfID: parsed.data.shelfID,
      readingStatus: parsed.data.readingStatus ?? "unread",
      addToQueue: parsed.data.addToQueue ?? false,
      addToPurchaseQueue: parsed.data.addToPurchaseQueue ?? false,
      placements: parsed.data.placements,
    });

    return NextResponse.json({
      ok: true,
      book: {
        BookID: book.BookID,
        Title: book.Title,
        Author: book.Author,
        Publisher: book.Publisher,
        ISBN: book.ISBN,
        ShelfID: book.ShelfID,
        ReadingStatus: book.ReadingStatus,
        CoverPath: book.CoverPath,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (message === "title_required") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}
