import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getPublicLibraryDetail } from "@/lib/explore";

type RouteContext = { params: Promise<{ libraryId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { libraryId } = await context.params;

  try {
    const detail = await getPublicLibraryDetail(libraryId);
    if (!detail) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, ...detail });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "load_failed" }, { status: 500 });
  }
}