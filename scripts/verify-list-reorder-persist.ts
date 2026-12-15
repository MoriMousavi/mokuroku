/**
 * End-to-end-ish: arrayMove + applyShelfBookOrders persistence for Path 2.
 * Run against local PGlite: pnpm exec tsx scripts/verify-list-reorder-persist.ts
 */
import { asc, eq } from "drizzle-orm";
import { arrayMove } from "../src/lib/array-move";
import { db } from "../src/lib/db";
import { bookPlacements, books, shelves, users } from "../src/lib/db/schema";
import { applyShelfBookOrders } from "../src/lib/placements";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`FAIL: ${msg}`);
}

async function readOrder(shelfID: string) {
  const rows = await db
    .select({
      BookID: bookPlacements.BookID,
      Title: books.Title,
      SortOrder: bookPlacements.SortOrder,
    })
    .from(bookPlacements)
    .innerJoin(books, eq(books.BookID, bookPlacements.BookID))
    .where(eq(bookPlacements.ShelfID, shelfID))
    .orderBy(asc(bookPlacements.SortOrder), asc(books.Title));
  return rows;
}

async function main() {
  const user = await db
    .select()
    .from(users)
    .where(eq(users.Email, "demo@mokuroku.local"))
    .then((r) => r[0]);
  assert(user, "demo user missing");

  const shelf = await db
    .select()
    .from(shelves)
    .limit(1)
    .then((r) => r[0]);
  assert(shelf, "shelf missing");

  const before = await readOrder(shelf.ShelfID);
  assert(before.length >= 5, `need ≥5 books, got ${before.length}`);
  console.log(
    "before:",
    before.map((b) => b.Title).join(" → "),
  );

  // first → last (explicit end slot = length)
  const ids = before.map((b) => b.BookID);
  const moved = arrayMove(ids, 0, ids.length);
  assert(moved[moved.length - 1] === ids[0], "first should be last");
  assert(
    moved.slice(0, -1).join(",") === ids.slice(1).join(","),
    "others keep relative order",
  );

  await applyShelfBookOrders({
    libraryID: before[0] ? (await db.select().from(bookPlacements).where(eq(bookPlacements.ShelfID, shelf.ShelfID)).then((r) => r[0]!.LibraryID)) : "",
    actorUserID: user.UserID,
    shelves: [{ shelfID: shelf.ShelfID, order: moved }],
  });

  const afterFirstLast = await readOrder(shelf.ShelfID);
  console.log(
    "after first→last:",
    afterFirstLast.map((b) => b.Title).join(" → "),
  );
  assert(
    afterFirstLast.map((b) => b.BookID).join(",") === moved.join(","),
    "persisted first→last",
  );

  // last → first
  const ids2 = afterFirstLast.map((b) => b.BookID);
  const moved2 = arrayMove(ids2, ids2.length - 1, 0);
  await applyShelfBookOrders({
    libraryID: afterFirstLast[0]
      ? (
          await db
            .select()
            .from(bookPlacements)
            .where(eq(bookPlacements.ShelfID, shelf.ShelfID))
            .then((r) => r[0]!.LibraryID)
        )
      : "",
    actorUserID: user.UserID,
    shelves: [{ shelfID: shelf.ShelfID, order: moved2 }],
  });
  const afterLastFirst = await readOrder(shelf.ShelfID);
  console.log(
    "after last→first:",
    afterLastFirst.map((b) => b.Title).join(" → "),
  );
  assert(
    afterLastFirst.map((b) => b.BookID).join(",") === moved2.join(","),
    "persisted last→first",
  );

  // adjacent: index 1 before index 3
  const ids3 = afterLastFirst.map((b) => b.BookID);
  const moved3 = arrayMove(ids3, 1, 3);
  await applyShelfBookOrders({
    libraryID: (
      await db
        .select()
        .from(bookPlacements)
        .where(eq(bookPlacements.ShelfID, shelf.ShelfID))
        .then((r) => r[0]!.LibraryID)
    ),
    actorUserID: user.UserID,
    shelves: [{ shelfID: shelf.ShelfID, order: moved3 }],
  });
  const afterAdj = await readOrder(shelf.ShelfID);
  console.log(
    "after adjacent:",
    afterAdj.map((b) => b.Title).join(" → "),
  );
  assert(
    afterAdj.map((b) => b.BookID).join(",") === moved3.join(","),
    "persisted adjacent",
  );

  // self no-op
  const self = arrayMove(
    afterAdj.map((b) => b.BookID),
    2,
    2,
  );
  assert(
    self.join(",") === afterAdj.map((b) => b.BookID).join(","),
    "self no-op",
  );

  // mid → mid
  const ids4 = afterAdj.map((b) => b.BookID);
  const moved4 = arrayMove(ids4, 2, 4);
  await applyShelfBookOrders({
    libraryID: (
      await db
        .select()
        .from(bookPlacements)
        .where(eq(bookPlacements.ShelfID, shelf.ShelfID))
        .then((r) => r[0]!.LibraryID)
    ),
    actorUserID: user.UserID,
    shelves: [{ shelfID: shelf.ShelfID, order: moved4 }],
  });
  const afterMid = await readOrder(shelf.ShelfID);
  console.log(
    "after mid:",
    afterMid.map((b) => b.Title).join(" → "),
  );
  assert(
    afterMid.map((b) => b.BookID).join(",") === moved4.join(","),
    "persisted mid",
  );

  // restore original order for UI tests
  await applyShelfBookOrders({
    libraryID: (
      await db
        .select()
        .from(bookPlacements)
        .where(eq(bookPlacements.ShelfID, shelf.ShelfID))
        .then((r) => r[0]!.LibraryID)
    ),
    actorUserID: user.UserID,
    shelves: [{ shelfID: shelf.ShelfID, order: ids }],
  });
  console.log("restored original order for UI");
  console.log("PASS: list reorder persistence");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
