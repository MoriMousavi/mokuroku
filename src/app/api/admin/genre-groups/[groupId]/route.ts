import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import { updateGenreGroup } from "@/lib/genres";

const patchBody = z.object({
  title: z.string().min(1).max(120).optional(),
  description: z.string().max(2000).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ groupId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  await ensureAdminBootstrap().catch(() => undefined);
  if (!(await isAdminUser(session.user.id))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { groupId } = await context.params;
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
    const group = await updateGenreGroup({
      actorUserID: session.user.id,
      genreGroupID: groupId,
      title: parsed.data.title,
      description: parsed.data.description,
      isActive: parsed.data.isActive,
      sortOrder: parsed.data.sortOrder,
    });
    return NextResponse.json({ ok: true, group });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (message === "not_found" || message === "title_required") {
      return NextResponse.json(
        { error: message },
        { status: message === "not_found" ? 404 : 400 },
      );
    }
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}
