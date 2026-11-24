import fs from "node:fs";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { resolveCoverFile } from "@/lib/covers";

type RouteContext = { params: Promise<{ fileName: string }> };

const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { fileName } = await context.params;
  const full = resolveCoverFile(fileName);
  if (!full) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const ext = fileName.split(".").pop()?.toLowerCase() ?? "jpg";
  const body = fs.readFileSync(full);
  return new NextResponse(body, {
    headers: {
      "Content-Type": MIME[ext] ?? "application/octet-stream",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
