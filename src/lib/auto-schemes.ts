import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { syncWhenChanged } from "@/lib/db/sync-state";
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
  const fingerprint = sql`
    SELECT md5(jsonb_build_array(
      'auto-schemes-v1',
      (SELECT coalesce(jsonb_agg(jsonb_build_array(
          b."BookID", b."LibraryID", b."Author", b."Publisher", b."ShelfID", b."IsActive"
        ) ORDER BY b."BookID"), '[]'::jsonb)
       FROM "Books" b
       WHERE b."LibraryID" = ${libraryID}
          OR b."BookID" IN (
            SELECT p."BookID" FROM "BookPlacements" p WHERE p."LibraryID" = ${libraryID}
          )),
      (SELECT coalesce(jsonb_agg(jsonb_build_array(
          p."BookPlacementID", p."BookID", p."ShelfID"
        ) ORDER BY p."BookPlacementID"), '[]'::jsonb)
       FROM "BookPlacements" p WHERE p."LibraryID" = ${libraryID}),
      (SELECT coalesce(jsonb_agg(jsonb_build_array(
          sc."ShelfSchemeID", sc."SchemeKind", sc."IsActive", sc."CreatedDateTime"
        ) ORDER BY sc."ShelfSchemeID"), '[]'::jsonb)
       FROM "ShelfSchemes" sc WHERE sc."LibraryID" = ${libraryID}),
      (SELECT coalesce(jsonb_agg(jsonb_build_array(
          sh."ShelfID", sh."ShelfSchemeID", sh."Name", sh."IsActive",
          sh."SortOrder", sh."CreatedDateTime"
        ) ORDER BY sh."ShelfID"), '[]'::jsonb)
       FROM "Shelves" sh
       INNER JOIN "ShelfSchemes" sc ON sc."ShelfSchemeID" = sh."ShelfSchemeID"
       WHERE sc."LibraryID" = ${libraryID})
    )::text)
  `;
  const task = syncWhenChanged(
    `auto_schemes_sync:${libraryID}`,
    fingerprint,
    async () => {
      const source = await loadAutoSchemeBooks(libraryID);
      for (const def of AUTO_SCHEMES) {
        await syncOne(libraryID, actorUserID, def, source);
      }
    },
  )
    .catch((err) => {
      console.error("syncAutoSchemes failed", err);
    })
    .finally(() => inflight.delete(libraryID));
  inflight.set(libraryID, task);
  return task;
}

type AutoBookMap = Map<
  string,
  { BookID: string; Author: string; Publisher: string }
>;

async function loadAutoSchemeBooks(libraryID: string): Promise<AutoBookMap> {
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
  return bookMap;
}

async function syncOne(
  libraryID: string,
  actorUserID: string,
  def: (typeof AUTO_SCHEMES)[number],
  source: AutoBookMap,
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
  const newShelves: Array<typeof shelves.$inferInsert> = [];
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
    newShelves.push(row);
    shelvesChanged = true;
    return row.ShelfID;
  }

  if (!generalID) generalID = await addShelf(GENERAL_SHELF_NAME, -1);

  const bookMap = source;
  const schemeShelfIDs = shelfRows.map((s) => s.ShelfID);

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
  const newPlacements: Array<typeof bookPlacements.$inferInsert> = [];
  const movedPlacements: Array<{ id: string; shelfID: string; order: number }> = [];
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
      movedPlacements.push({
        id: current.BookPlacementID,
        shelfID: targetID,
        order,
      });
    } else {
      newPlacements.push({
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

  for (let i = 0; i < newShelves.length; i += 200) {
    await db.insert(shelves).values(newShelves.slice(i, i + 200));
  }
  for (let i = 0; i < newPlacements.length; i += 200) {
    await db.insert(bookPlacements).values(newPlacements.slice(i, i + 200));
  }
  for (let i = 0; i < movedPlacements.length; i += 200) {
    const chunk = movedPlacements.slice(i, i + 200);
    await db.execute(sql`
      UPDATE "BookPlacements" AS p
      SET "ShelfID" = v."shelfID",
          "SortOrder" = v."order",
          "ModifiedBy" = ${actorUserID},
          "ModifiedDateTime" = ${now}
      FROM jsonb_to_recordset(${JSON.stringify(chunk)}::jsonb)
        AS v(id text, "shelfID" text, "order" integer)
      WHERE p."BookPlacementID" = v.id
    `);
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
    const updates = order.map((id, i) => ({ id, order: i }));
    for (let i = 0; i < updates.length; i += 200) {
      const chunk = updates.slice(i, i + 200);
      await db.execute(sql`
        UPDATE "Shelves" AS sh
        SET "SortOrder" = v."order",
            "ModifiedBy" = ${actorUserID},
            "ModifiedDateTime" = ${now}
        FROM jsonb_to_recordset(${JSON.stringify(chunk)}::jsonb)
          AS v(id text, "order" integer)
        WHERE sh."ShelfID" = v.id
      `);
    }
    invalidateCache(`shelves:${schemeID}`);
  }
  if (shelvesChanged || placementsChanged) invalidateCache(`schemes:${libraryID}`);
}
