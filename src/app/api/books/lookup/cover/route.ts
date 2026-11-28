import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  lookupBookMetadata,
  suggestFromCoverImage,
} from "@/lib/book-lookup";
import { saveCoverBuffer } from "@/lib/covers";
import { takeToken } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const limited = takeToken(
    `book-cover:${session.user.id}`,
    20,
    15 * 60 * 1000,
  );
  if (!limited.ok) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSec: limited.retryAfterSec },
      { status: 429 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  const file = form.get("cover");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "cover_required" }, { status: 400 });
  }

  const mimeType = file.type || "image/jpeg";
  const buffer = Buffer.from(await file.arrayBuffer());

  let coverPath: string;
  try {
    coverPath = (
      await saveCoverBuffer({
        buffer,
        mimeType,
        ownerUserID: session.user.id,
      })
    ).CoverPath;
  } catch (err) {
    const message = err instanceof Error ? err.message : "invalid_image";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const vision = await suggestFromCoverImage(
    buffer.toString("base64"),
    mimeType,
  );

  if (vision.ok && vision.suggestion) {
    let suggestions = [vision.suggestion];
    if (vision.suggestion.Title.length >= 2) {
      try {
        const web = await lookupBookMetadata(vision.suggestion.Title);
        suggestions = [vision.suggestion, ...web];
      } catch {
        /* keep vision only */
      }
    }
    return NextResponse.json({
      ok: true,
      coverPath,
      vision: true,
      suggestion: vision.suggestion,
      suggestions,
    });
  }

  return NextResponse.json({
    ok: true,
    coverPath,
    vision: false,
    error: vision.error ?? "vision_unavailable",
    suggestions: [],
  });
}
