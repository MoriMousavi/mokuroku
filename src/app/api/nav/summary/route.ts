import { NextResponse } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import {
  countActiveBooksInLibrary,
  countPurchaseQueue,
  countReadingQueue,
} from "@/lib/books";
import { db } from "@/lib/db";
import { lendingRequests } from "@/lib/db/schema";
import { getOwnedLibrary } from "@/lib/libraries";

/** Lightweight sidebar counters — read-only, no schema changes. */
export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const libraryId = url.searchParams.get("libraryId");
  if (!libraryId) {
    return NextResponse.json({ error: "library_required" }, { status: 400 });
  }

  const library = await getOwnedLibrary(session.user.id, libraryId);
  if (!library) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const openStatuses = ["requested", "approved"] as const;

  try {
    const [queueCount, purchaseCount, booksCount, lentRow, borrowedRow] =
      await Promise.all([
        countReadingQueue(libraryId),
        countPurchaseQueue(libraryId),
        countActiveBooksInLibrary(libraryId),
        db
          .select({ count: sql<number>`count(*)` })
          .from(lendingRequests)
          .where(
            and(
              eq(lendingRequests.OwnerUserID, session.user.id),
              inArray(lendingRequests.Status, [...openStatuses]),
            ),
          )
          .then((rows) => rows[0]),
        db
          .select({ count: sql<number>`count(*)` })
          .from(lendingRequests)
          .where(
            and(
              eq(lendingRequests.BorrowerUserID, session.user.id),
              inArray(lendingRequests.Status, [...openStatuses]),
            ),
          )
          .then((rows) => rows[0]),
      ]);

    return NextResponse.json({
      ok: true,
      counts: {
        books: booksCount,
        readingQueue: queueCount,
        purchaseQueue: purchaseCount,
        lent: Number(lentRow?.count ?? 0),
        borrowed: Number(borrowedRow?.count ?? 0),
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "summary_failed" }, { status: 500 });
  }
}
