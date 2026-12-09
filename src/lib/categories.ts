import { and, asc, count, eq, inArray, isNull, or } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { SUBJECT_CATEGORY_SEED } from "@/lib/catalogs/subject-categories";
import { db } from "@/lib/db";
import {
  bookSubjects,
  books,
  categories,
  type Category,
} from "@/lib/db/schema";
import { serializeStringList } from "@/lib/catalogs/book-catalogs";

export type CategoryTreeNode = Category & {
  Children: Array<Category & { BookCount: number; Children: Category[] }>;
  BookCount: number;
};

/** Idempotent seed of the fixed two-level subject taxonomy. Never invents extras. */
export async function ensureSubjectCategorySeed(): Promise<void> {
  const now = new Date().toISOString();
  const existing = await db
    .select({ CategoryID: categories.CategoryID })
    .from(categories);
  const have = new Set(existing.map((r) => r.CategoryID));

  const rows: Array<typeof categories.$inferInsert> = [];
  SUBJECT_CATEGORY_SEED.forEach((main, mainIndex) => {
    if (!have.has(main.CategoryID)) {
      rows.push({
        CategoryID: main.CategoryID,
        Title: main.Title,
        Description: main.Description ?? "",
        ParentCategoryID: null,
        SortOrder: mainIndex,
        IsActive: true,
        CreatedBy: "seed",
        CreatedDateTime: now,
        ModifiedBy: "seed",
        ModifiedDateTime: now,
      });
    }
    main.children.forEach((sub, subIndex) => {
      if (!have.has(sub.CategoryID)) {
        rows.push({
          CategoryID: sub.CategoryID,
          Title: sub.Title,
          Description: sub.Description ?? "",
          ParentCategoryID: main.CategoryID,
          SortOrder: subIndex,
          IsActive: true,
          CreatedBy: "seed",
          CreatedDateTime: now,
          ModifiedBy: "seed",
          ModifiedDateTime: now,
        });
      }
    });
  });

  if (rows.length === 0) return;
  for (const row of rows) {
    await db.insert(categories).values(row).onConflictDoNothing();
  }
}

export async function getCategory(
  categoryID: string,
): Promise<Category | null> {
  const row = await db
    .select()
    .from(categories)
    .where(eq(categories.CategoryID, categoryID))
    .limit(1)
    .then((rows) => rows[0]);
  return row ?? null;
}

export async function listCategories(params?: {
  activeOnly?: boolean;
  parentCategoryID?: string | null;
}): Promise<Category[]> {
  await ensureSubjectCategorySeed();
  const clauses = [];
  if (params?.activeOnly) clauses.push(eq(categories.IsActive, true));
  if (params && "parentCategoryID" in (params ?? {})) {
    if (params.parentCategoryID == null) {
      clauses.push(isNull(categories.ParentCategoryID));
    } else {
      clauses.push(eq(categories.ParentCategoryID, params.parentCategoryID));
    }
  }
  return db
    .select()
    .from(categories)
    .where(clauses.length ? and(...clauses) : undefined)
    .orderBy(asc(categories.SortOrder), asc(categories.Title));
}

export async function listCategoryTree(params?: {
  activeOnly?: boolean;
  includeBookCounts?: boolean;
}): Promise<CategoryTreeNode[]> {
  const all = await listCategories({
    activeOnly: params?.activeOnly,
  });
  const mains = all.filter((c) => !c.ParentCategoryID);
  const byParent = new Map<string, Category[]>();
  for (const c of all) {
    if (!c.ParentCategoryID) continue;
    const list = byParent.get(c.ParentCategoryID) ?? [];
    list.push(c);
    byParent.set(c.ParentCategoryID, list);
  }

  let counts = new Map<string, number>();
  if (params?.includeBookCounts) {
    counts = await categoryBookCounts(all.map((c) => c.CategoryID));
  }

  return mains.map((main) => ({
    ...main,
    Children: (byParent.get(main.CategoryID) ?? []).map((child) => ({
      ...child,
      BookCount: counts.get(child.CategoryID) ?? 0,
      Children: [] as Category[],
    })),
    BookCount: counts.get(main.CategoryID) ?? 0,
  }));
}

async function categoryBookCounts(
  categoryIDs: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (categoryIDs.length === 0) return map;

  const mainRows = await db
    .select({
      CategoryID: books.MainCategoryID,
      N: count(),
    })
    .from(books)
    .where(
      and(
        eq(books.IsActive, true),
        inArray(books.MainCategoryID, categoryIDs),
      ),
    )
    .groupBy(books.MainCategoryID);

  const subRows = await db
    .select({
      CategoryID: books.SubCategoryID,
      N: count(),
    })
    .from(books)
    .where(
      and(eq(books.IsActive, true), inArray(books.SubCategoryID, categoryIDs)),
    )
    .groupBy(books.SubCategoryID);

  for (const row of [...mainRows, ...subRows]) {
    if (!row.CategoryID) continue;
    map.set(row.CategoryID, (map.get(row.CategoryID) ?? 0) + Number(row.N));
  }
  return map;
}

export async function categoryUsageCount(categoryID: string): Promise<number> {
  const row = await db
    .select({ N: count() })
    .from(books)
    .where(
      and(
        eq(books.IsActive, true),
        or(
          eq(books.MainCategoryID, categoryID),
          eq(books.SubCategoryID, categoryID),
        ),
      ),
    )
    .then((rows) => rows[0]);
  return Number(row?.N ?? 0);
}

export async function createCategory(params: {
  actorUserID: string;
  title: string;
  description?: string;
  parentCategoryID?: string | null;
  sortOrder?: number;
}): Promise<Category> {
  const title = params.title.trim();
  if (!title) throw new Error("title_required");

  let parentCategoryID: string | null = params.parentCategoryID ?? null;
  if (parentCategoryID) {
    const parent = await getCategory(parentCategoryID);
    if (!parent) throw new Error("parent_not_found");
    if (parent.ParentCategoryID) throw new Error("parent_must_be_main");
  }

  const now = new Date().toISOString();
  const categoryID = randomUUID();
  const siblings = await listCategories({ parentCategoryID });
  const sortOrder =
    params.sortOrder ??
    (siblings.reduce((max, c) => Math.max(max, c.SortOrder), -1) + 1);

  await db.insert(categories).values({
    CategoryID: categoryID,
    Title: title,
    Description: (params.description ?? "").trim(),
    ParentCategoryID: parentCategoryID,
    SortOrder: sortOrder,
    IsActive: true,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  });

  const created = await getCategory(categoryID);
  if (!created) throw new Error("create_failed");
  return created;
}

export async function updateCategory(params: {
  actorUserID: string;
  categoryID: string;
  title?: string;
  description?: string;
  parentCategoryID?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}): Promise<Category> {
  const existing = await getCategory(params.categoryID);
  if (!existing) throw new Error("not_found");

  let parentCategoryID = existing.ParentCategoryID;
  if (params.parentCategoryID !== undefined) {
    parentCategoryID = params.parentCategoryID;
    if (parentCategoryID === params.categoryID) {
      throw new Error("invalid_parent");
    }
    if (parentCategoryID) {
      if (!existing.ParentCategoryID && parentCategoryID) {
        // Moving a main under another main is not supported in two-level UI.
        throw new Error("main_cannot_nest");
      }
      const parent = await getCategory(parentCategoryID);
      if (!parent) throw new Error("parent_not_found");
      if (parent.ParentCategoryID) throw new Error("parent_must_be_main");
    } else if (existing.ParentCategoryID) {
      // Promoting a sub to main is allowed.
      parentCategoryID = null;
    }
  }

  if (params.isActive === false) {
    // deactivating is always allowed (preferred over delete)
  }

  const now = new Date().toISOString();
  await db
    .update(categories)
    .set({
      Title: params.title !== undefined ? params.title.trim() : existing.Title,
      Description:
        params.description !== undefined
          ? params.description.trim()
          : existing.Description,
      ParentCategoryID: parentCategoryID,
      IsActive:
        params.isActive !== undefined ? params.isActive : existing.IsActive,
      SortOrder:
        params.sortOrder !== undefined ? params.sortOrder : existing.SortOrder,
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(categories.CategoryID, params.categoryID));

  // Keep legacy book text fields in sync when title changes.
  if (params.title !== undefined && params.title.trim() !== existing.Title) {
    const nextTitle = params.title.trim();
    if (!existing.ParentCategoryID) {
      await db
        .update(books)
        .set({
          PrimaryCategory: nextTitle,
          ModifiedBy: params.actorUserID,
          ModifiedDateTime: now,
        })
        .where(eq(books.MainCategoryID, params.categoryID));
    } else {
      await db
        .update(books)
        .set({
          TopicsJson: serializeStringList([nextTitle]),
          ModifiedBy: params.actorUserID,
          ModifiedDateTime: now,
        })
        .where(eq(books.SubCategoryID, params.categoryID));
    }
  }

  const updated = await getCategory(params.categoryID);
  if (!updated) throw new Error("not_found");
  return updated;
}

export async function deactivateCategory(params: {
  actorUserID: string;
  categoryID: string;
}): Promise<Category> {
  return updateCategory({
    actorUserID: params.actorUserID,
    categoryID: params.categoryID,
    isActive: false,
  });
}

/** Hard delete only when unused; otherwise callers should deactivate. */
export async function deleteCategoryIfUnused(params: {
  actorUserID: string;
  categoryID: string;
}): Promise<"deleted" | "in_use"> {
  const existing = await getCategory(params.categoryID);
  if (!existing) throw new Error("not_found");

  const used = await categoryUsageCount(params.categoryID);
  if (used > 0) return "in_use";

  // Also block delete if any child is used or exists — prefer deactivate.
  const children = await listCategories({
    parentCategoryID: params.categoryID,
  });
  for (const child of children) {
    if ((await categoryUsageCount(child.CategoryID)) > 0) return "in_use";
  }

  // Soft-policy: never hard-delete seeded or used trees; deactivate instead.
  await deactivateCategory(params);
  for (const child of children) {
    await deactivateCategory({
      actorUserID: params.actorUserID,
      categoryID: child.CategoryID,
    });
  }
  return "deleted";
}

export type ResolvedSubject = {
  MainCategoryID: string | null;
  SubCategoryID: string | null;
  MainTitle: string;
  SubTitle: string;
};

export async function resolveSubjectPair(params: {
  mainCategoryID?: string | null;
  subCategoryID?: string | null;
  /** When true, inactive categories are rejected for new assignments. */
  requireActive?: boolean;
}): Promise<ResolvedSubject> {
  const mainID = (params.mainCategoryID ?? "").trim() || null;
  const subID = (params.subCategoryID ?? "").trim() || null;

  if (!mainID && !subID) {
    return {
      MainCategoryID: null,
      SubCategoryID: null,
      MainTitle: "",
      SubTitle: "",
    };
  }
  if (!mainID || !subID) throw new Error("subject_pair_required");

  const main = await getCategory(mainID);
  const sub = await getCategory(subID);
  if (!main || !sub) throw new Error("category_not_found");
  if (main.ParentCategoryID) throw new Error("main_must_be_top");
  if (sub.ParentCategoryID !== main.CategoryID) {
    throw new Error("sub_parent_mismatch");
  }
  if (params.requireActive) {
    if (!main.IsActive || !sub.IsActive) throw new Error("category_inactive");
  }

  return {
    MainCategoryID: main.CategoryID,
    SubCategoryID: sub.CategoryID,
    MainTitle: main.Title,
    SubTitle: sub.Title,
  };
}

/** When main changes, clear sub unless it still belongs to the new main. */
export function retainSubIfCompatible(params: {
  previousMainID: string | null | undefined;
  nextMainID: string | null | undefined;
  previousSubID: string | null | undefined;
  subParentID: string | null | undefined;
}): string | null {
  const nextMain = params.nextMainID ?? null;
  const prevSub = params.previousSubID ?? null;
  if (!nextMain || !prevSub) return null;
  if (params.subParentID === nextMain) return prevSub;
  return null;
}

export async function syncBookSubjectFields(params: {
  bookID: string;
  actorUserID: string;
  mainCategoryID: string | null;
  subCategoryID: string | null;
  mainTitle: string;
  subTitle: string;
}): Promise<void> {
  const now = new Date().toISOString();
  await db
    .update(books)
    .set({
      MainCategoryID: params.mainCategoryID,
      SubCategoryID: params.subCategoryID,
      PrimaryCategory: params.mainTitle,
      TopicsJson: params.subTitle
        ? serializeStringList([params.subTitle])
        : "[]",
      ModifiedBy: params.actorUserID,
      ModifiedDateTime: now,
    })
    .where(eq(books.BookID, params.bookID));

  // Mirror primary subject into BookSubjects for future multi-subject.
  const existingPrimary = await db
    .select()
    .from(bookSubjects)
    .where(
      and(
        eq(bookSubjects.BookID, params.bookID),
        eq(bookSubjects.IsPrimary, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);

  if (!params.mainCategoryID || !params.subCategoryID) {
    if (existingPrimary) {
      await db
        .delete(bookSubjects)
        .where(eq(bookSubjects.BookSubjectID, existingPrimary.BookSubjectID));
    }
    return;
  }

  if (existingPrimary) {
    await db
      .update(bookSubjects)
      .set({
        MainCategoryID: params.mainCategoryID,
        SubCategoryID: params.subCategoryID,
        ModifiedBy: params.actorUserID,
        ModifiedDateTime: now,
      })
      .where(eq(bookSubjects.BookSubjectID, existingPrimary.BookSubjectID));
    return;
  }

  await db.insert(bookSubjects).values({
    BookSubjectID: randomUUID(),
    BookID: params.bookID,
    MainCategoryID: params.mainCategoryID,
    SubCategoryID: params.subCategoryID,
    IsPrimary: true,
    SortOrder: 0,
    CreatedBy: params.actorUserID,
    CreatedDateTime: now,
    ModifiedBy: params.actorUserID,
    ModifiedDateTime: now,
  });
}
