import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { activeBookCountSql } from "@/lib/books";
import { db } from "@/lib/db";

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

  const userID = session.user.id;
  try {
    const result = await db.execute(sql`
      SELECT
        ${activeBookCountSql(libraryId)} AS books,
        (SELECT count(*) FROM "Books"
          WHERE "LibraryID" = ${libraryId} AND "IsActive" = true
            AND "QueuePriority" IS NOT NULL) AS "readingQueue",
        (SELECT count(*) FROM "Books"
          WHERE "LibraryID" = ${libraryId} AND "IsActive" = true
            AND "PurchaseQueuePriority" IS NOT NULL) AS "purchaseQueue",
        (SELECT count(*) FROM "LendingRequests"
          WHERE "OwnerUserID" = ${userID}
            AND "Status" IN ('requested', 'approved')) AS lent,
        (SELECT count(*) FROM "LendingRequests"
          WHERE "BorrowerUserID" = ${userID}
            AND "Status" IN ('requested', 'approved')) AS borrowed
      FROM "Libraries"
      WHERE "LibraryID" = ${libraryId}
        AND "OwnerUserID" = ${userID}
        AND "IsActive" = true
      LIMIT 1
    `);
    const row = result.rows[0] as Record<string, unknown> | undefined;
    if (!row) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      counts: {
        books: Number(row.books ?? 0),
        readingQueue: Number(row.readingQueue ?? 0),
        purchaseQueue: Number(row.purchaseQueue ?? 0),
        lent: Number(row.lent ?? 0),
        borrowed: Number(row.borrowed ?? 0),
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "summary_failed" }, { status: 500 });
  }
}
