import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import {
  createCategory,
  ensureSubjectCategorySeed,
  listCategoryTree,
} from "@/lib/categories";

const createSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  parentCategoryID: z.string().max(64).nullable().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  await ensureSubjectCategorySeed().catch(() => undefined);

  const url = new URL(request.url);
  const activeOnly = url.searchParams.get("activeOnly") !== "0";
  const includeBookCounts = url.searchParams.get("counts") === "1";
  const tree = url.searchParams.get("tree") !== "0";

  try {
    if (tree) {
      const categories = await listCategoryTree({
        activeOnly,
        includeBookCounts,
      });
      // When activeOnly, also filter inactive children.
      const shaped = activeOnly
        ? categories.map((main) => ({
            ...main,
            Children: main.Children.filter((c) => c.IsActive),
            children: main.Children.filter((c) => c.IsActive),
          }))
        : categories.map((main) => ({
            ...main,
            children: main.Children,
          }));
      return NextResponse.json({ ok: true, categories: shaped });
    }

    const categories = await listCategoryTree({ activeOnly });
    return NextResponse.json({ ok: true, categories });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  await ensureAdminBootstrap().catch(() => undefined);
  if (!(await isAdminUser(session.user.id))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const category = await createCategory({
      actorUserID: session.user.id,
      title: parsed.data.title,
      description: parsed.data.description,
      parentCategoryID: parsed.data.parentCategoryID ?? null,
      sortOrder: parsed.data.sortOrder,
    });
    return NextResponse.json({ ok: true, category });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (
      message === "title_required" ||
      message === "parent_not_found" ||
      message === "parent_must_be_main"
    ) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}
