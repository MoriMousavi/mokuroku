import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { readCoverThumbnail } from "@/lib/cover-thumbnails";
import { readCoverFile, userCanAccessStoredImage } from "@/lib/covers";

type RouteContext = { params: Promise<{ fileName: string }> };

export async function GET(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { fileName } = await context.params;
  const allowed = await userCanAccessStoredImage(session.user.id, fileName);
  if (!allowed) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const thumbnail = new URL(request.url).searchParams.get("Size") === "Thumbnail";
  const file = thumbnail
    ? await readCoverThumbnail(fileName)
    : await readCoverFile(fileName);
  if (!file) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mimeType,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
