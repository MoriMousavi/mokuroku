import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { createBook } from "@/lib/books";
import { createBookBodySchema } from "@/lib/book-payload";
import { getOwnedLibrary } from "@/lib/libraries";
import { takeToken } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const limited = await takeToken(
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

  const parsed = createBookBodySchema.safeParse(json);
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
    const d = parsed.data;
    const totalVolumes = Number(
      String(d.totalVolumes ?? "")
        .replace(/[^\d]/g, "")
        .trim(),
    );
    const createAll =
      !!d.createAllVolumes &&
      Number.isFinite(totalVolumes) &&
      totalVolumes >= 2 &&
      totalVolumes <= 40;

    const baseInput = {
      libraryID: d.libraryID,
      actorUserID: session.user.id,
      title: d.title,
      titleFa: d.titleFa,
      titleEn: d.titleEn,
      titleOriginal: d.titleOriginal,
      author: d.author,
      publisher: d.publisher,
      translator: d.translator,
      isbn: d.isbn,
      publishYear: d.publishYear,
      language: d.language,
      originalLanguage: d.originalLanguage,
      sourceLanguage: d.sourceLanguage,
      isTranslation: d.isTranslation,
      editionNote: d.editionNote,
      description: d.description,
      bookTypeID: d.bookTypeID,
      workKind: d.workKind,
      primaryCategory: d.primaryCategory,
      mainCategoryID: d.mainCategoryID,
      subCategoryID: d.subCategoryID,
      genreIDs: d.genreIDs,
      genres: d.genres,
      topics: d.topics,
      keywords: d.keywords,
      keywordIDs: d.keywordIDs,
      printRun: d.printRun,
      editionNumber: d.editionNumber,
      volumeNumber: d.volumeNumber,
      totalVolumes: d.totalVolumes,
      isSetPrice: d.isSetPrice ?? false,
      coverPriceAmount: d.coverPriceAmount,
      coverPriceCurrency: d.coverPriceCurrency,
      bookFormat: d.bookFormat,
      bindingType: d.bindingType,
      isSlipcase: d.isSlipcase,
      trimSize: d.trimSize,
      pageCount: d.pageCount,
      chapterCount: d.chapterCount,
      durationMinutes: d.durationMinutes,
      pastReadings: d.pastReadings,
      acquiredDate: d.acquiredDate,
      purchasePriceAmount: d.purchasePriceAmount,
      purchasePriceCurrency: d.purchasePriceCurrency,
      bookstore: d.bookstore,
      isGift: d.isGift,
      giftFrom: d.giftFrom,
      storageLocation: d.storageLocation,
      physicalCondition: d.physicalCondition,
      personalNote: d.personalNote,
      relatedLinks: d.relatedLinks,
      readingStartedAt: d.readingStartedAt,
      readingFinishedAt: d.readingFinishedAt,
      readingProgressPercent: d.readingProgressPercent,
      readingNotes: d.readingNotes,
      quotes: d.quotes,
      characters: d.characters,
      plotSummary: d.plotSummary,
      readerTakeaways: d.readerTakeaways,
      coverPath: d.coverPath,
      coverColor: d.coverColor,
      enrichmentSource: d.enrichmentSource,
      shelfID: d.shelfID,
      readingStatus: d.readingStatus ?? "unread",
      userRating: d.userRating,
      masterpieceTier: d.masterpieceTier,
      workID: d.workID,
      addToQueue: d.addToQueue ?? false,
      addToPurchaseQueue: d.addToPurchaseQueue ?? false,
      placements: d.placements,
    };

    let book;
    let createdCount = 1;
    if (createAll) {
      const first = await createBook({
        ...baseInput,
        volumeNumber: "1",
        totalVolumes: String(totalVolumes),
      });
      book = first;
      for (let n = 2; n <= totalVolumes; n += 1) {
        await createBook({
          ...baseInput,
          workID: first.WorkID || first.BookID,
          volumeNumber: String(n),
          totalVolumes: String(totalVolumes),
          // Avoid N duplicate queue entries for the same multi-volume set.
          addToQueue: false,
          addToPurchaseQueue: false,
          // Page/study stay empty for copies — user fills later.
          pageCount: null,
          chapterCount: null,
          durationMinutes: null,
          readingStatus: "unread",
          readingStartedAt: "",
          readingFinishedAt: "",
          readingProgressPercent: 0,
          readingNotes: "",
          quotes: "",
          pastReadings: [],
          userRating: null,
          // Set/series price lives on volume 1 only.
          ...(d.isSetPrice
            ? {
                isSetPrice: true,
                coverPriceAmount: null,
                purchasePriceAmount: null,
              }
            : { isSetPrice: false }),
        });
      }
      createdCount = totalVolumes;
    } else {
      book = await createBook(baseInput);
    }

    return NextResponse.json({
      ok: true,
      createdCount,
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
    if (
      message === "title_required" ||
      message === "author_required" ||
      message === "invalid_reading_dates" ||
      message === "subject_pair_required" ||
      message === "category_not_found" ||
      message === "main_must_be_top" ||
      message === "sub_parent_mismatch" ||
      message === "category_inactive" ||
      message === "invalid_cover_color"
    ) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}
