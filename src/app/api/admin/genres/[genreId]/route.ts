import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import { deactivateOrRefuseGenre, updateGenre } from "@/lib/genres";

const patchBody = z.object({
  title: z.string().min(1).max(120).optional(),
  description: z.string().max(2000).optional(),
  genreGroupID: z.string().min(1).max(80).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
  /** Soft-deactivate; refused as hard delete when books still use it. */
  deactivate: z.boolean().optional(),
});

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }
  await ensureAdminBootstrap().catch(() => undefined);
  if (!(await isAdminUser(session.user.id))) {
    return { error: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  return { session };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ genreId: string }> },
) {
  const gate = await requireAdmin();
  if ("error" in gate && gate.error) return gate.error;
  const userID = gate.session!.user!.id!;
  const { genreId } = await context.params;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = patchBody.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    if (parsed.data.deactivate) {
      const result = await deactivateOrRefuseGenre({
        actorUserID: userID,
        genreID: genreId,
      });
      return NextResponse.json({
        ok: true,
        deactivated: result.deactivated,
        bookCount: result.bookCount,
        message:
          result.bookCount > 0
            ? "genre_in_use_deactivated"
            : "genre_deactivated",
      });
    }

    const genre = await updateGenre({
      actorUserID: userID,
      genreID: genreId,
      title: parsed.data.title,
      description: parsed.data.description,
      genreGroupID: parsed.data.genreGroupID,
      isActive: parsed.data.isActive,
      sortOrder: parsed.data.sortOrder,
    });
    return NextResponse.json({ ok: true, genre });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (
      message === "not_found" ||
      message === "title_required" ||
      message === "group_not_found"
    ) {
      return NextResponse.json(
        { error: message },
        { status: message === "not_found" ? 404 : 400 },
      );
    }
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}
