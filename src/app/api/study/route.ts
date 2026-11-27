import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  STUDY_KINDS,
  searchStudy,
  type StudySearchKind,
} from "@/lib/study-search";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").slice(0, 120);
  const kindRaw = url.searchParams.get("kind") ?? "";
  const kind = (STUDY_KINDS as readonly string[]).includes(kindRaw)
    ? (kindRaw as StudySearchKind)
    : "";
  const limitRaw = Number(url.searchParams.get("limit") ?? "300");
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(300, Math.round(limitRaw)))
    : 300;
  try {
    const result = await searchStudy({
      ownerUserID: session.user.id,
      query,
      kind,
      limit,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "search_failed" }, { status: 500 });
  }
}
