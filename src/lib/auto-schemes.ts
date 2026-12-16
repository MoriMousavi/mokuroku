import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { invalidateCache } from "@/lib/db/query-cache";
import {
  bookPlacements,
  books,
  shelfSchemes,
  shelves,
  type ShelfScheme,
} from "@/lib/db/schema";

export const GENERAL_SHELF_NAME = "عمومی";

type AutoKind = "author_auto" | "publisher_auto";

const AUTO_SCHEMES: Array<{
  kind: AutoKind;
  name: string;
  key: (book: { Author: string; Publisher: string }) => string;
}> = [
  {
    kind: "author_auto",
    name: "بر اساس نویسنده",
    key: (b) => firstAuthor(b.Author),
  },
  {
    kind: "publisher_auto",
    name: "بر اساس ناشر",
    key: (b) => cleanName(b.Publisher),
  },
];

const EMPTY_VALUES = new Set(["", "-", "—", "–", "نامشخص", "ناشناخته", "ناشناس", "نامعلوم", "unknown"]);

function cleanName(value: string | null | undefined): string {
  const v = (value ?? "").replace(/\s+/g, " ").trim();
  return EMPTY_VALUES.has(v.toLowerCase()) ? "" : v;
}

function firstAuthor(value: string | null | undefined): string {
  const first = (value ?? "").split(/\s*(?:،|,|؛|;|\n|\sو\s|\sand\s|&)\s*/i)[0];
  return cleanName(first);
}

function nameKey(value: string): string {
  return value
    .replace(/[\u200c\u200b]/g, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("fa");
}

const inflight = new Map<string, Promise<void>>();

export function syncAutoSchemes(
  libraryID: string,
  actorUserID: string,
): Promise<void> {
  const running = inflight.get(libraryID);
  if (running) return running;
  const task = (async () => {
    for (const def of AUTO_SCHEMES) {
      await syncOne(libraryID, actorUserID, def);
    }
  })()
    .catch((err) => {
      console.error("syncAutoSchemes failed", err);
    })
    .finally(() => inflight.delete(libraryID));
  inflight.set(libraryID, task);
  return task;
}

async function syncOne(
  libraryID: string,
  actorUserID: string,
  def: (typeof AUTO_SCHEMES)[number],
) {
  const now = new Date().toISOString();
  let scheme: ShelfScheme | undefined = await db
    .select()
    .from(shelfSchemes)
    .where(
      and(
        eq(shelfSchemes.LibraryID, libraryID),
        eq(shelfSchemes.SchemeKind, def.kind),
        eq(shelfSchemes.IsActive, true),
      ),
    )
    .orderBy(asc(shelfSchemes.CreatedDateTime))
    .limit(1)
    .then((rows) => rows[0]);

  if (!scheme) {
    scheme = {
      ShelfSchemeID: randomUUID(),
      LibraryID: libraryID,
      Name: def.name,
      SchemeKind: def.kind,
      IsDefault: false,
      GridColumns: 1,
      GridRows: 0,
      UseCoverImageOnSpine: true,
      IsActive: true,
      CreatedBy: actorUserID,
      CreatedDateTime: now,
      ModifiedBy: actorUserID,
      ModifiedDateTime: now,
    };
    await db.insert(shelfSchemes).values(scheme);
    invalidateCache(`schemes:${libraryID}`);
  }
  const schemeID = scheme.ShelfSchemeID;

  const shelfRows = await db
    .select()
    .from(shelves)
    .where(and(eq(shelves.ShelfSchemeID, schemeID), eq(shelves.IsActive, true)))
    .orderBy(asc(shelves.SortOrder), asc(shelves.CreatedDateTime));

  const byKey = new Map<string, string>();
  let generalID = "";
  for (const s of shelfRows) {
    if (!generalID && s.Name === GENERAL_SHELF_NAME) generalID = s.ShelfID;
    else byKey.set(nameKey(s.Name), s.ShelfID);
  }

  let shelvesChanged = false;
  async function addShelf(name: string, sortOrder: number): Promise<string> {
    const row = {
      ShelfID: randomUUID(),
      ShelfSchemeID: schemeID,
      Name: name,
      SortOrder: sortOrder,
      IsLocked: false,
      IsActive: true,
      CreatedBy: actorUserID,
      CreatedDateTime: now,
      ModifiedBy: actorUserID,
      ModifiedDateTime: now,
    };
    await db.insert(shelves).values(row);
    shelvesChanged = true;
    return row.ShelfID;
  }

  if (!generalID) generalID = await addShelf(GENERAL_SHELF_NAME, -1);

  // Only books that already sit on a real shelf (or have books.ShelfID) join
  // auto author/publisher layouts. Queue-only / unshelved copies stay out.
  const placed = await db
    .select({
      BookID: books.BookID,
      Author: books.Author,
      Publisher: books.Publisher,
      PlacementShelfID: bookPlacements.ShelfID,
      BookShelfID: books.ShelfID,
    })
    .from(bookPlacements)
    .innerJoin(books, eq(books.BookID, bookPlacements.BookID))
    .where(and(eq(bookPlacements.LibraryID, libraryID), eq(books.IsActive, true)));
  const legacy = await db
    .select({
      BookID: books.BookID,
      Author: books.Author,
      Publisher: books.Publisher,
      ShelfID: books.ShelfID,
    })
    .from(books)
    .where(and(eq(books.LibraryID, libraryID), eq(books.IsActive, true)));
  const bookMap = new Map<
    string,
    { BookID: string; Author: string; Publisher: string }
  >();
  for (const b of placed) {
    if (!b.PlacementShelfID && !b.BookShelfID) continue;
    bookMap.set(b.BookID, {
      BookID: b.BookID,
      Author: b.Author,
      Publisher: b.Publisher,
    });
  }
  for (const b of legacy) {
    if (!b.ShelfID) continue;
    if (bookMap.has(b.BookID)) continue;
    bookMap.set(b.BookID, {
      BookID: b.BookID,
      Author: b.Author,
      Publisher: b.Publisher,
    });
  }

  const schemeShelfIDs = (
    await db
      .select({ ShelfID: shelves.ShelfID })
      .from(shelves)
      .where(and(eq(shelves.ShelfSchemeID, schemeID), eq(shelves.IsActive, true)))
  ).map((r) => r.ShelfID);

  const existing = schemeShelfIDs.length
    ? await db
        .select()
        .from(bookPlacements)
        .where(
          and(
            eq(bookPlacements.LibraryID, libraryID),
            inArray(bookPlacements.ShelfID, schemeShelfIDs),
          ),
        )
    : [];
  const placementByBook = new Map(existing.map((p) => [p.BookID, p]));
  const shelfCounts = new Map<string, number>();
  for (const p of existing) {
    if (p.ShelfID) shelfCounts.set(p.ShelfID, (shelfCounts.get(p.ShelfID) ?? 0) + 1);
  }

  let placementsChanged = false;
  for (const book of bookMap.values()) {
    const name = def.key(book);
    const current = placementByBook.get(book.BookID);
    if (current && !(current.ShelfID === generalID && name)) continue;

    let targetID = generalID;
    if (name) {
      const key = nameKey(name);
      let id = byKey.get(key);
      if (!id) {
        id = await addShelf(name, 1000 + byKey.size);
        byKey.set(key, id);
      }
      targetID = id;
    }
    if (current && current.ShelfID === targetID) continue;

    const order = shelfCounts.get(targetID) ?? 0;
    shelfCounts.set(targetID, order + 1);
    if (current) {
      await db
        .update(bookPlacements)
        .set({
          ShelfID: targetID,
          SortOrder: order,
          ModifiedBy: actorUserID,
          ModifiedDateTime: now,
        })
        .where(eq(bookPlacements.BookPlacementID, current.BookPlacementID));
    } else {
      await db.insert(bookPlacements).values({
        BookPlacementID: randomUUID(),
        BookID: book.BookID,
        LibraryID: libraryID,
        ShelfID: targetID,
        SortOrder: order,
        CreatedBy: actorUserID,
        CreatedDateTime: now,
        ModifiedBy: actorUserID,
        ModifiedDateTime: now,
      });
    }
    placementsChanged = true;
  }

  if (shelvesChanged) {
    const all = await db
      .select()
      .from(shelves)
      .where(and(eq(shelves.ShelfSchemeID, schemeID), eq(shelves.IsActive, true)));
    const rest = all
      .filter((s) => s.ShelfID !== generalID)
      .sort((a, b) => a.Name.localeCompare(b.Name, "fa"));
    const order = [generalID, ...rest.map((s) => s.ShelfID)];
    for (let i = 0; i < order.length; i++) {
      await db
        .update(shelves)
        .set({ SortOrder: i, ModifiedBy: actorUserID, ModifiedDateTime: now })
        .where(eq(shelves.ShelfID, order[i]!));
    }
    invalidateCache(`shelves:${schemeID}`);
  }
  if (shelvesChanged || placementsChanged) invalidateCache(`schemes:${libraryID}`);
}
