import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { exportLibraryForUser } from "@/lib/books";

type RouteContext = { params: Promise<{ libraryId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { libraryId } = await context.params;
  const payload = await exportLibraryForUser(session.user.id, libraryId);
  if (!payload) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const safeName = payload.LibraryName.replace(/[^\w\u0600-\u06FF-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 60);
  const stamp = payload.ExportedAt.slice(0, 10);
  const fileName = `mokuroku-${safeName || "library"}-${stamp}.json`;

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
