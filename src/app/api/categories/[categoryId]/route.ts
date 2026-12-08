import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import {
  categoryUsageCount,
  deactivateCategory,
  deleteCategoryIfUnused,
  getCategory,
  updateCategory,
} from "@/lib/categories";

const patchSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  parentCategoryID: z.string().max(64).nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

type RouteContext = { params: Promise<{ categoryId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { categoryId } = await context.params;
  const category = await getCategory(categoryId);
  if (!category) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const bookCount = await categoryUsageCount(categoryId);
  return NextResponse.json({ ok: true, category, bookCount });
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  await ensureAdminBootstrap().catch(() => undefined);
  if (!(await isAdminUser(session.user.id))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { categoryId } = await context.params;
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const category = await updateCategory({
      actorUserID: session.user.id,
      categoryID: categoryId,
      ...parsed.data,
    });
    return NextResponse.json({ ok: true, category });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (
      message === "parent_not_found" ||
      message === "parent_must_be_main" ||
      message === "main_cannot_nest" ||
      message === "invalid_parent"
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

  await ensureAdminBootstrap().catch(() => undefined);
  if (!(await isAdminUser(session.user.id))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { categoryId } = await context.params;
  try {
    const result = await deleteCategoryIfUnused({
      actorUserID: session.user.id,
      categoryID: categoryId,
    });
    if (result === "in_use") {
      const category = await deactivateCategory({
        actorUserID: session.user.id,
        categoryID: categoryId,
      });
      return NextResponse.json({
        ok: true,
        deactivated: true,
        inUse: true,
        category,
      });
    }
    const category = await getCategory(categoryId);
    return NextResponse.json({
      ok: true,
      deactivated: true,
      inUse: false,
      category,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "delete_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    console.error(err);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
}
