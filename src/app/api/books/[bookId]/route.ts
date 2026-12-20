import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  getBookDetailForUser,
  getOwnedBookForUser,
  softDeleteBook,
  updateBookFields,
  updateBookPurchaseQueue,
  updateBookReading,
  updateBookShelf,
} from "@/lib/books";
import { bookFieldsSchema } from "@/lib/book-payload";
import { BOOK_READING_STATUSES } from "@/lib/db/schema";
import {
  removeBookPlacement,
  upsertBookPlacement,
} from "@/lib/placements";

type RouteContext = { params: Promise<{ bookId: string }> };

const queueAction = z.enum(["add", "remove", "up", "down"]);
const purchaseQueueAction = z.enum(["add", "remove", "up", "down", "bought"]);

const bodySchema = bookFieldsSchema
  .extend({
    readingStatus: z.enum(BOOK_READING_STATUSES).optional(),
    queue: queueAction.optional(),
    purchaseQueue: purchaseQueueAction.optional(),
    shelfID: z.union([z.string().uuid(), z.null()]).optional(),
    placement: z
      .object({
        libraryID: z.string().uuid(),
        shelfID: z.union([z.string().uuid(), z.null()]),
      })
      .optional(),
    removePlacementLibraryID: z.string().uuid().optional(),
  })
  .refine(
    (v) =>
      Object.entries(v).some(
        ([key, val]) =>
          key !== undefined && val !== undefined && key.length > 0,
      ),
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

    if (
      data.purchaseQueue === "bought" &&
      (data.shelfID !== undefined ||
        data.purchasePriceAmount !== undefined ||
        data.coverPriceAmount !== undefined ||
        data.bookstore !== undefined ||
        data.acquiredDate !== undefined ||
        data.isGift !== undefined)
    ) {
      await updateBookFields({
        bookID: bookId,
        actorUserID: session.user.id,
        preferredShelfID: data.shelfID,
        purchasePriceAmount: data.purchasePriceAmount,
        purchasePriceCurrency: data.purchasePriceCurrency,
        coverPriceAmount: data.coverPriceAmount,
        coverPriceCurrency: data.coverPriceCurrency,
        bookstore: data.bookstore,
        acquiredDate: data.acquiredDate,
        isGift: data.isGift,
        giftFrom: data.giftFrom,
      });
      await updateBookPurchaseQueue({
        bookID: bookId,
        actorUserID: session.user.id,
        queue: "bought",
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

    const fieldKeys = [
      "title",
      "titleFa",
      "titleEn",
      "titleOriginal",
      "author",
      "publisher",
      "translator",
      "isbn",
      "publishYear",
      "language",
      "originalLanguage",
      "sourceLanguage",
      "isTranslation",
      "editionNote",
      "description",
      "bookTypeID",
      "workKind",
      "primaryCategory",
      "mainCategoryID",
      "subCategoryID",
      "genreIDs",
      "genres",
      "topics",
      "keywords",
      "keywordIDs",
      "printRun",
      "editionNumber",
      "volumeNumber",
      "totalVolumes",
      "isSetPrice",
      "coverPriceAmount",
      "coverPriceCurrency",
      "bookFormat",
      "bindingType",
      "trimSize",
      "pageCount",
      "chapterCount",
      "studyIntro",
      "coreIdea",
      "studyCritique",
      "studyConclusion",
      "durationMinutes",
      "acquiredDate",
      "purchasePriceAmount",
      "purchasePriceCurrency",
      "bookstore",
      "isGift",
      "giftFrom",
      "storageLocation",
      "physicalCondition",
      "personalNote",
      "readingStartedAt",
      "readingFinishedAt",
      "readingProgressPercent",
      "reread",
      "readingNotes",
      "quotes",
      "characters",
      "plotSummary",
      "readerTakeaways",
      "lastingImpression",
      "personalEvaluation",
      "readingStatus",
      "userRating",
      "masterpieceTier",
      "workID",
      "coverColor",
    ] as const;

    const hasFields = fieldKeys.some((k) => data[k] !== undefined);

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
        bookTypeID: data.bookTypeID,
        workKind: data.workKind,
        primaryCategory: data.primaryCategory,
        mainCategoryID: data.mainCategoryID,
        subCategoryID: data.subCategoryID,
        genreIDs: data.genreIDs,
        genres: data.genres,
        topics: data.topics,
        keywords: data.keywords,
        keywordIDs: data.keywordIDs,
        printRun: data.printRun,
        editionNumber: data.editionNumber,
        volumeNumber: data.volumeNumber,
        totalVolumes: data.totalVolumes,
        isSetPrice: data.isSetPrice,
        coverPriceAmount: data.coverPriceAmount,
        coverPriceCurrency: data.coverPriceCurrency,
        bookFormat: data.bookFormat,
        bindingType: data.bindingType,
        trimSize: data.trimSize,
        pageCount: data.pageCount,
        chapterCount: data.chapterCount,
        studyIntro: data.studyIntro,
        coreIdea: data.coreIdea,
        studyCritique: data.studyCritique,
        studyConclusion: data.studyConclusion,
        durationMinutes: data.durationMinutes,
        acquiredDate: data.acquiredDate,
        purchasePriceAmount: data.purchasePriceAmount,
        purchasePriceCurrency: data.purchasePriceCurrency,
        bookstore: data.bookstore,
        isGift: data.isGift,
        giftFrom: data.giftFrom,
        storageLocation: data.storageLocation,
        physicalCondition: data.physicalCondition,
        personalNote: data.personalNote,
        relatedLinks: data.relatedLinks,
        readingStartedAt: data.readingStartedAt,
        readingFinishedAt: data.readingFinishedAt,
        readingProgressPercent: data.readingProgressPercent,
        reread: data.reread,
        readingNotes: data.readingNotes,
        quotes: data.quotes,
        characters: data.characters,
        plotSummary: data.plotSummary,
        readerTakeaways: data.readerTakeaways,
        lastingImpression: data.lastingImpression,
        personalEvaluation: data.personalEvaluation,
        readingStatus: data.readingStatus,
        userRating: data.userRating,
        masterpieceTier: data.masterpieceTier,
        workID: data.workID,
        coverColor: data.coverColor,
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
    if (
      message === "title_required" ||
      message === "author_required" ||
      message === "invalid_reading_dates" ||
      message === "invalid_cover_color"
    ) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { bookId } = await context.params;
  try {
    await softDeleteBook(session.user.id, bookId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "delete_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    console.error(err);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
}
