import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { listOwnerLibraries } from "@/lib/libraries";
import { listGiftGiverNames } from "@/lib/books";
import {
  createKeyword,
  listKeywords,
  listPrimaryCategories,
  listStorageLocations,
  listTagValues,
  rewriteKeyword,
  updateKeyword,
  deactivateKeyword,
} from "@/lib/keywords";

const createSchema = z.object({
  Term: z.string().trim().min(1).max(120),
  Meaning: z.string().trim().min(1).max(4000),
  NameEn: z.string().trim().max(200).optional(),
});

const patchSchema = z.object({
  Mode: z.enum(["rewrite", "update", "delete"]).optional(),
  From: z.string().trim().min(1).max(80).optional(),
  To: z.string().trim().max(80).nullable().optional(),
  KeywordID: z.string().uuid().optional(),
  Term: z.string().trim().min(1).max(120).optional(),
  Meaning: z.string().trim().min(1).max(4000).optional(),
  NameEn: z.string().trim().max(200).optional(),
});

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL(request.url);
  const field = url.searchParams.get("field");
  const q = url.searchParams.get("q") ?? undefined;
  if (field === "categories") {
    const categories = await listPrimaryCategories(session.user.id);
    return NextResponse.json({ ok: true, categories });
  }
  if (field === "storage") {
    const [used, owned] = await Promise.all([
      listStorageLocations(session.user.id),
      listOwnerLibraries(session.user.id),
    ]);
    const defaultName =
      (owned.find((l) => l.IsDefault) ?? owned[0])?.Name ?? "";
    const locations = [
      ...new Set([...owned.map((l) => l.Name.trim()), ...used].filter(Boolean)),
    ];
    return NextResponse.json({ ok: true, locations, defaultName });
  }
  if (field === "giftFrom") {
    const names = await listGiftGiverNames(session.user.id);
    return NextResponse.json({ ok: true, names });
  }
  if (field === "topics" || field === "genres") {
    const keywords = await listTagValues(session.user.id, field);
    return NextResponse.json({ ok: true, keywords });
  }
  const keywords = await listKeywords(session.user.id, q);
  return NextResponse.json({ ok: true, keywords });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  try {
    const { keyword, created } = await createKeyword({
      ownerUserID: session.user.id,
      term: parsed.data.Term,
      meaning: parsed.data.Meaning,
      nameEn: parsed.data.NameEn,
    });
    return NextResponse.json({
      ok: true,
      created,
      keyword: {
        KeywordID: keyword.KeywordID,
        Term: keyword.Term,
        Meaning: keyword.Meaning,
        NameEn: keyword.NameEn,
        BookCount: 0,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (message === "term_required" || message === "meaning_required") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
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
  const data = parsed.data;
  const mode =
    data.Mode ??
    (data.KeywordID && data.Term === undefined && data.Meaning === undefined && data.NameEn === undefined && data.From === undefined
      ? "delete"
      : data.KeywordID
        ? "update"
        : "rewrite");

  try {
    if (mode === "rewrite") {
      if (!data.From) {
        return NextResponse.json({ error: "invalid_body" }, { status: 400 });
      }
      const changed = await rewriteKeyword(
        session.user.id,
        data.From,
        data.To ?? null,
      );
      const keywords = await listKeywords(session.user.id);
      return NextResponse.json({ ok: true, changed, keywords });
    }
    if (mode === "delete") {
      if (!data.KeywordID) {
        return NextResponse.json({ error: "invalid_body" }, { status: 400 });
      }
      await deactivateKeyword(session.user.id, data.KeywordID);
      const keywords = await listKeywords(session.user.id);
      return NextResponse.json({ ok: true, keywords });
    }
    if (!data.KeywordID) {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }
    const keyword = await updateKeyword({
      ownerUserID: session.user.id,
      keywordID: data.KeywordID,
      term: data.Term,
      meaning: data.Meaning,
      nameEn: data.NameEn,
    });
    const keywords = await listKeywords(session.user.id);
    return NextResponse.json({
      ok: true,
      keyword: {
        KeywordID: keyword.KeywordID,
        Term: keyword.Term,
        Meaning: keyword.Meaning,
        NameEn: keyword.NameEn,
      },
      keywords,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (
      message === "not_found" ||
      message === "duplicate_identity" ||
      message === "term_required" ||
      message === "meaning_required"
    ) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}
