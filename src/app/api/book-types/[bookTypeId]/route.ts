import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import { updateBookType } from "@/lib/book-types";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(400).optional(),
  isActive: z.boolean().optional(),
  isOther: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ bookTypeId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  await ensureAdminBootstrap().catch(() => undefined);
  if (!(await isAdminUser(session.user.id))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { bookTypeId } = await context.params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const result = await updateBookType({
    actorUserID: session.user.id,
    bookTypeID: bookTypeId,
    title: parsed.data.title,
    description: parsed.data.description,
    isActive: parsed.data.isActive,
    isOther: parsed.data.isOther,
  });
  if (!result.ok) {
    const status =
      result.error === "not_found"
        ? 404
        : result.error === "duplicate_title" || result.error === "other_exists"
          ? 409
          : 400;
    return NextResponse.json({ error: result.error }, { status });
  }
  return NextResponse.json({ ok: true, type: result.type });
}
