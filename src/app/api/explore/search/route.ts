import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { searchPublicBooks } from "@/lib/explore";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const limitRaw = Number(url.searchParams.get("limit") ?? "24");
  const limit = Number.isFinite(limitRaw) ? limitRaw : 24;

  if (q.length < 1) {
    return NextResponse.json({ ok: true, results: [] });
  }

  try {
    const results = await searchPublicBooks({ query: q, limit });
    return NextResponse.json({ ok: true, results });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "search_failed" }, { status: 500 });
  }
}