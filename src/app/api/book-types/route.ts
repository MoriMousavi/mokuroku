import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import { createBookType, listBookTypes } from "@/lib/book-types";

const createSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).optional(),
  isOther: z.boolean().optional(),
});

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const adminFlag = new URL(request.url).searchParams.get("admin") === "1";
  let includeInactive = false;
  if (adminFlag) {
    await ensureAdminBootstrap().catch(() => undefined);
    if (!(await isAdminUser(session.user.id))) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    includeInactive = true;
  }

  const types = await listBookTypes({ includeInactive });
  return NextResponse.json({ ok: true, types });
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

  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const result = await createBookType({
    actorUserID: session.user.id,
    title: parsed.data.title,
    description: parsed.data.description,
    isOther: parsed.data.isOther,
  });
  if (!result.ok) {
    const status =
      result.error === "duplicate_title" || result.error === "other_exists"
        ? 409
        : 400;
    return NextResponse.json({ error: result.error }, { status });
  }
  return NextResponse.json({ ok: true, type: result.type });
}
