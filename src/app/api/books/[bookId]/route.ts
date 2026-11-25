import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  getBookDetailForUser,
  getOwnedBookForUser,
  updateBookFields,
  updateBookPurchaseQueue,
  updateBookReading,
  updateBookShelf,
} from "@/lib/books";
import { BOOK_READING_STATUSES, BOOK_WORK_KINDS } from "@/lib/db/schema";
import {
  removeBookPlacement,
  upsertBookPlacement,
} from "@/lib/placements";

type RouteContext = { params: Promise<{ bookId: string }> };

const queueAction = z.enum(["add", "remove", "up", "down"]);
const purchaseQueueAction = z.enum(["add", "remove", "up", "down", "bought"]);

const bodySchema = z
  .object({
    readingStatus: z.enum(BOOK_READING_STATUSES).optional(),
    queue: queueAction.optional(),
    purchaseQueue: purchaseQueueAction.optional(),
    userRating: z.union([z.number().int().min(1).max(5), z.null()]).optional(),
    shelfID: z.union([z.string().uuid(), z.null()]).optional(),
    placement: z
      .object({
        libraryID: z.string().uuid(),
        shelfID: z.union([z.string().uuid(), z.null()]),
      })
      .optional(),
    removePlacementLibraryID: z.string().uuid().optional(),
    title: z.string().min(1).max(300).optional(),
    titleFa: z.string().max(300).optional(),
    titleEn: z.string().max(300).optional(),
    titleOriginal: z.string().max(300).optional(),
    author: z.string().max(300).optional(),
    publisher: z.string().max(300).optional(),
    translator: z.string().max(300).optional(),
    isbn: z.string().max(40).optional(),
    publishYear: z.string().max(20).optional(),
    language: z.string().max(20).optional(),
    originalLanguage: z.string().max(20).optional(),
    sourceLanguage: z.string().max(20).optional(),
    isTranslation: z.boolean().optional(),
    editionNote: z.string().max(300).optional(),
    description: z.string().max(8000).optional(),
    workKind: z.enum(BOOK_WORK_KINDS).optional(),
    characters: z.string().max(8000).optional(),
    plotSummary: z.string().max(8000).optional(),
    readerTakeaways: z.string().max(8000).optional(),
  })
  .refine(
    (v) =>
      v.readingStatus !== undefined ||
      v.queue !== undefined ||
      v.purchaseQueue !== undefined ||
      v.shelfID !== undefined ||
      v.placement !== undefined ||
      v.removePlacementLibraryID !== undefined ||
      v.title !== undefined ||
      v.titleFa !== undefined ||
      v.titleEn !== undefined ||
      v.titleOriginal !== undefined ||
      v.author !== undefined ||
      v.publisher !== undefined ||
      v.translator !== undefined ||
      v.isbn !== undefined ||
      v.publishYear !== undefined ||
      v.language !== undefined ||
      v.originalLanguage !== undefined ||
      v.sourceLanguage !== undefined ||
      v.isTranslation !== undefined ||
      v.editionNote !== undefined ||
      v.description !== undefined ||
      v.workKind !== undefined ||
      v.characters !== undefined ||
      v.plotSummary !== undefined ||
      v.readerTakeaways !== undefined ||
      v.userRating !== undefined,
    { message: "empty" },
  );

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
    const data = parsed.data;

    if (data.removePlacementLibraryID !== undefined) {
      await removeBookPlacement({
        actorUserID: session.user.id,
        bookID: bookId,
        libraryID: data.removePlacementLibraryID,
      });
      const book = await getBookDetailForUser(session.user.id, bookId);
      if (!book) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
      return NextResponse.json({ ok: true, book });
    }

    if (data.placement !== undefined) {
      await upsertBookPlacement({
        actorUserID: session.user.id,
        bookID: bookId,
        libraryID: data.placement.libraryID,
        shelfID: data.placement.shelfID,
      });
      const book = await getBookDetailForUser(session.user.id, bookId);
      if (!book) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
      return NextResponse.json({ ok: true, book });
    }

    if (data.shelfID !== undefined) {
      const book = await updateBookShelf({
        bookID: bookId,
        actorUserID: session.user.id,
        shelfID: data.shelfID,
      });
      return NextResponse.json({ ok: true, book });
    }

    if (data.purchaseQueue !== undefined) {
      await updateBookPurchaseQueue({
        bookID: bookId,
        actorUserID: session.user.id,
        queue: data.purchaseQueue,
      });
      const book = await getBookDetailForUser(session.user.id, bookId);
      if (!book) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
      return NextResponse.json({ ok: true, book });
    }

    const hasFields =
      data.title !== undefined ||
      data.author !== undefined ||
      data.publisher !== undefined ||
      data.translator !== undefined ||
      data.titleFa !== undefined ||
      data.titleEn !== undefined ||
      data.titleOriginal !== undefined ||
      data.isbn !== undefined ||
      data.publishYear !== undefined ||
      data.language !== undefined ||
      data.originalLanguage !== undefined ||
      data.sourceLanguage !== undefined ||
      data.isTranslation !== undefined ||
      data.editionNote !== undefined ||
      data.description !== undefined ||
      data.workKind !== undefined ||
      data.characters !== undefined ||
      data.plotSummary !== undefined ||
      data.readerTakeaways !== undefined ||
      data.readingStatus !== undefined ||
      data.userRating !== undefined;

    if (hasFields && data.queue === undefined) {
      const book = await updateBookFields({
        bookID: bookId,
        actorUserID: session.user.id,
        title: data.title,
        titleFa: data.titleFa,
        titleEn: data.titleEn,
        titleOriginal: data.titleOriginal,
        author: data.author,
        publisher: data.publisher,
        translator: data.translator,
        isbn: data.isbn,
        publishYear: data.publishYear,
        language: data.language,
        originalLanguage: data.originalLanguage,
        sourceLanguage: data.sourceLanguage,
        isTranslation: data.isTranslation,
        editionNote: data.editionNote,
        description: data.description,
        workKind: data.workKind,
        characters: data.characters,
        plotSummary: data.plotSummary,
        readerTakeaways: data.readerTakeaways,
        readingStatus: data.readingStatus,
        userRating: data.userRating,
      });
      return NextResponse.json({ ok: true, book });
    }

    await updateBookReading({
      bookID: bookId,
      actorUserID: session.user.id,
      readingStatus: data.readingStatus,
      queue: data.queue,
    });
    const book = await getBookDetailForUser(session.user.id, bookId);
    if (!book) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, book });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message === "invalid_shelf" || message === "invalid_library") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    if (message === "title_required") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}