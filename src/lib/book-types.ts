import { randomUUID } from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { bookTypes, books } from "@/lib/db/schema";
import {
  BOOK_TYPE_SEEDS,
  LEGACY_WORK_KIND_TO_CODE,
} from "@/lib/book-types-seed";

export type BookTypeRow = {
  BookTypeID: string;
  BookTypeTitle: string;
  BookTypeDescription: string;
  BookTypeCode: string;
  IsOther: boolean;
  IsActive: boolean;
  SortOrder: number;
  SelectionCount: number;
  CreatedBy: string;
  CreatedDateTime: string;
  ModifiedBy: string;
  ModifiedDateTime: string;
};

function normalizeTitle(title: string): string {
  return title.trim().replace(/\s+/g, " ");
}

function slugifyCode(title: string): string {
  const base = title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  return base || `type_${randomUUID().slice(0, 8)}`;
}

/** Usage = books pointing at BookTypeID, or legacy WorkKind matching BookTypeCode. */
async function selectionCounts(): Promise<Map<string, number>> {
  const rows = await db
    .select({
      BookTypeID: books.BookTypeID,
      WorkKind: books.WorkKind,
    })
    .from(books)
    .where(eq(books.IsActive, true));

  const byId = new Map<string, number>();
  const byCode = new Map<string, number>();
  for (const row of rows) {
    const id = (row.BookTypeID ?? "").trim();
    if (id) {
      byId.set(id, (byId.get(id) ?? 0) + 1);
      continue;
    }
    const code = (row.WorkKind ?? "").trim();
    if (code) byCode.set(code, (byCode.get(code) ?? 0) + 1);
  }

  const types = await db.select().from(bookTypes);
  const counts = new Map<string, number>();
  for (const t of types) {
    const fromId = byId.get(t.BookTypeID) ?? 0;
    const fromCode = byCode.get(t.BookTypeCode) ?? 0;
    counts.set(t.BookTypeID, fromId + fromCode);
  }
  return counts;
}

function sortForPicker<T extends { IsOther: boolean; SelectionCount: number; SortOrder: number; BookTypeTitle: string }>(
  rows: T[],
): T[] {
  return [...rows].sort((a, b) => {
    if (a.IsOther !== b.IsOther) return a.IsOther ? 1 : -1;
    if (b.SelectionCount !== a.SelectionCount) {
      return b.SelectionCount - a.SelectionCount;
    }
    if (a.SortOrder !== b.SortOrder) return a.SortOrder - b.SortOrder;
    return a.BookTypeTitle.localeCompare(b.BookTypeTitle, "fa");
  });
}

export async function listBookTypes(options?: {
  includeInactive?: boolean;
}): Promise<BookTypeRow[]> {
  const includeInactive = !!options?.includeInactive;
  const rows = includeInactive
    ? await db.select().from(bookTypes)
    : await db.select().from(bookTypes).where(eq(bookTypes.IsActive, true));
  const counts = await selectionCounts();
  const mapped: BookTypeRow[] = rows.map((row) => ({
    BookTypeID: row.BookTypeID,
    BookTypeTitle: row.BookTypeTitle,
    BookTypeDescription: row.BookTypeDescription,
    BookTypeCode: row.BookTypeCode,
    IsOther: !!row.IsOther,
    IsActive: !!row.IsActive,
    SortOrder: row.SortOrder,
    SelectionCount: counts.get(row.BookTypeID) ?? 0,
    CreatedBy: row.CreatedBy,
    CreatedDateTime: row.CreatedDateTime,
    ModifiedBy: row.ModifiedBy,
    ModifiedDateTime: row.ModifiedDateTime,
  }));
  return sortForPicker(mapped);
}

export async function getBookTypeByID(
  bookTypeID: string,
): Promise<BookTypeRow | null> {
  const id = bookTypeID.trim();
  if (!id) return null;
  const row = await db
    .select()
    .from(bookTypes)
    .where(eq(bookTypes.BookTypeID, id))
    .limit(1)
    .then((r) => r[0]);
  if (!row) return null;
  const counts = await selectionCounts();
  return {
    BookTypeID: row.BookTypeID,
    BookTypeTitle: row.BookTypeTitle,
    BookTypeDescription: row.BookTypeDescription,
    BookTypeCode: row.BookTypeCode,
    IsOther: !!row.IsOther,
    IsActive: !!row.IsActive,
    SortOrder: row.SortOrder,
    SelectionCount: counts.get(row.BookTypeID) ?? 0,
    CreatedBy: row.CreatedBy,
    CreatedDateTime: row.CreatedDateTime,
    ModifiedBy: row.ModifiedBy,
    ModifiedDateTime: row.ModifiedDateTime,
  };
}

export async function resolveBookTypeRef(input: {
  bookTypeID?: string | null;
  workKind?: string | null;
}): Promise<{ BookTypeID: string; WorkKind: string } | null> {
  const id = (input.bookTypeID ?? "").trim();
  if (id) {
    const row = await getBookTypeByID(id);
    if (!row || !row.IsActive) return null;
    return { BookTypeID: row.BookTypeID, WorkKind: row.BookTypeCode };
  }

  const kind = (input.workKind ?? "").trim();
  if (!kind) return { BookTypeID: "", WorkKind: "" };

  const mapped = LEGACY_WORK_KIND_TO_CODE[kind] ?? kind;
  const byCode = await db
    .select()
    .from(bookTypes)
    .where(and(eq(bookTypes.BookTypeCode, mapped), eq(bookTypes.IsActive, true)))
    .limit(1)
    .then((r) => r[0]);
  if (byCode) {
    return { BookTypeID: byCode.BookTypeID, WorkKind: byCode.BookTypeCode };
  }
  // Preserve unknown legacy code without inventing a new BookType row.
  return { BookTypeID: "", WorkKind: kind };
}

async function titleTaken(
  title: string,
  exceptID?: string,
): Promise<boolean> {
  const normalized = normalizeTitle(title);
  const rows = await db.select().from(bookTypes);
  return rows.some((row) => {
    if (exceptID && row.BookTypeID === exceptID) return false;
    return normalizeTitle(row.BookTypeTitle) === normalized;
  });
}

export async function createBookType(params: {
  actorUserID: string;
  title: string;
  description?: string;
  isOther?: boolean;
}): Promise<{ ok: true; type: BookTypeRow } | { ok: false; error: string }> {
  const title = normalizeTitle(params.title);
  if (!title) return { ok: false, error: "title_required" };
  if (title.length > 120) return { ok: false, error: "title_too_long" };
  if (await titleTaken(title)) return { ok: false, error: "duplicate_title" };

  const wantOther = !!params.isOther;
  if (wantOther) {
    const existingOther = await db
      .select({ BookTypeID: bookTypes.BookTypeID })
      .from(bookTypes)
      .where(eq(bookTypes.IsOther, true))
      .limit(1)
      .then((r) => r[0]);
    if (existingOther) return { ok: false, error: "other_exists" };
  }

  const now = new Date().toISOString();
  let code = slugifyCode(title);
  const codeClash = await db
    .select({ BookTypeID: bookTypes.BookTypeID })
    .from(bookTypes)
    .where(eq(bookTypes.BookTypeCode, code))
    .limit(1)
    .then((r) => r[0]);
  if (codeClash) code = `${code}_${randomUUID().slice(0, 6)}`;

  const maxSort = await db
    .select({ m: sql<number>`coalesce(max(${bookTypes.SortOrder}), 0)` })
    .from(bookTypes)
    .where(eq(bookTypes.IsOther, false))
    .then((r) => Number(r[0]?.m ?? 0));

  const id = `bt_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await db.insert(bookTypes).values({
    BookTypeID: id,
    BookTypeTitle: title,
    BookTypeDescription: (params.description ?? "").trim().slice(0, 400),
    BookTypeCode: code,
    IsOther: wantOther,
    IsActive: true,
    SortOrder: wantOther ? 1000 : maxSort + 10,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  });

  const type = await getBookTypeByID(id);
  if (!type) return { ok: false, error: "create_failed" };
  return { ok: true, type };
}

export async function updateBookType(params: {
  actorUserID: string;
  bookTypeID: string;
  title?: string;
  description?: string;
  isActive?: boolean;
  isOther?: boolean;
}): Promise<{ ok: true; type: BookTypeRow } | { ok: false; error: string }> {
  const existing = await db
    .select()
    .from(bookTypes)
    .where(eq(bookTypes.BookTypeID, params.bookTypeID))
    .limit(1)
    .then((r) => r[0]);
  if (!existing) return { ok: false, error: "not_found" };

  const title =
    params.title !== undefined
      ? normalizeTitle(params.title)
      : existing.BookTypeTitle;
  if (!title) return { ok: false, error: "title_required" };
  if (title.length > 120) return { ok: false, error: "title_too_long" };
  if (await titleTaken(title, existing.BookTypeID)) {
    return { ok: false, error: "duplicate_title" };
  }

  let isOther = existing.IsOther;
  if (params.isOther !== undefined) {
    if (params.isOther && !existing.IsOther) {
      const other = await db
        .select({ BookTypeID: bookTypes.BookTypeID })
        .from(bookTypes)
        .where(
          and(eq(bookTypes.IsOther, true), ne(bookTypes.BookTypeID, existing.BookTypeID)),
        )
        .limit(1)
        .then((r) => r[0]);
      if (other) return { ok: false, error: "other_exists" };
    }
    isOther = params.isOther;
  }

  const now = new Date().toISOString();
  await db
    .update(bookTypes)
    .set({
      BookTypeTitle: title,
      BookTypeDescription:
        params.description !== undefined
          ? params.description.trim().slice(0, 400)
          : existing.BookTypeDescription,
      IsActive:
        params.isActive !== undefined ? !!params.isActive : existing.IsActive,
      IsOther: isOther,
      SortOrder: isOther ? 1000 : existing.SortOrder,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(bookTypes.BookTypeID, existing.BookTypeID));

  // Keep denormalized WorkKind titles in sync only for code; title lives on BookTypes.
  const type = await getBookTypeByID(existing.BookTypeID);
  if (!type) return { ok: false, error: "update_failed" };
  return { ok: true, type };
}

export function bookTypeLabelFromRow(
  row: Pick<BookTypeRow, "BookTypeTitle"> | null | undefined,
  fallbackWorkKind?: string,
): string {
  if (row?.BookTypeTitle) return row.BookTypeTitle;
  const kind = (fallbackWorkKind ?? "").trim();
  if (!kind) return "";
  const seed = BOOK_TYPE_SEEDS.find(
    (s) =>
      s.BookTypeCode === kind ||
      LEGACY_WORK_KIND_TO_CODE[kind] === s.BookTypeCode,
  );
  return seed?.BookTypeTitle || kind;
}
