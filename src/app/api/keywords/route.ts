import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { listKeywords, rewriteKeyword } from "@/lib/keywords";

const patchSchema = z.object({
  From: z.string().trim().min(1).max(80),
  To: z.string().trim().max(80).nullable(),
});

export async function GET() {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const keywords = await listKeywords(session.user.id);
  return NextResponse.json({ ok: true, keywords });
}

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const changed = await rewriteKeyword(
    session.user.id,
    parsed.data.From,
    parsed.data.To || null,
  );
  const keywords = await listKeywords(session.user.id);
  return NextResponse.json({ ok: true, changed, keywords });
}
