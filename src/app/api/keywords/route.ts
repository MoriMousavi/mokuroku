import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { listOwnerLibraries } from "@/lib/libraries";
import {
  listKeywords,
  listPrimaryCategories,
  listStorageLocations,
  listTagValues,
  rewriteKeyword,
} from "@/lib/keywords";

const patchSchema = z.object({
  From: z.string().trim().min(1).max(80),
  To: z.string().trim().max(80).nullable(),
});

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const field = new URL(request.url).searchParams.get("field");
  if (field === "categories") {
    const categories = await listPrimaryCategories(session.user.id);
    return NextResponse.json({ ok: true, categories });
  }
  if (field === "storage") {
    const [used, owned] = await Promise.all([
      listStorageLocations(session.user.id),
      listOwnerLibraries(session.user.id),
    ]);
    const defaultName = (owned.find((l) => l.IsDefault) ?? owned[0])?.Name ?? "";
    const locations = [
      ...new Set([...owned.map((l) => l.Name.trim()), ...used].filter(Boolean)),
    ];
    return NextResponse.json({ ok: true, locations, defaultName });
  }
  const keywords =
    field === "topics" || field === "genres"
      ? await listTagValues(session.user.id, field)
      : await listKeywords(session.user.id);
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
