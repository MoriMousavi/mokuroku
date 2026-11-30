import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { saveCoverBuffer } from "@/lib/covers";
import { takeToken } from "@/lib/rate-limit";

const ALLOWED_HOSTS = [
  "upload.wikimedia.org",
  "thumb.wikimedia.org",
  "covers.openlibrary.org",
  "books.google.com",
];

function isAllowed(url: URL) {
  return (
    url.protocol === "https:" &&
    ALLOWED_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))
  );
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const limited = await takeToken(
    `book-cover-url:${session.user.id}`,
    40,
    10 * 60 * 1000,
  );
  if (!limited.ok) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  let target: URL;
  try {
    const body = (await request.json()) as { url?: string };
    target = new URL(String(body.url ?? ""));
  } catch {
    return NextResponse.json({ error: "invalid_url" }, { status: 400 });
  }
  if (!isAllowed(target)) {
    return NextResponse.json({ error: "invalid_url" }, { status: 400 });
  }

  try {
    const res = await fetch(target, {
      headers: { "User-Agent": "Mokuroku/1.0 (personal library app)" },
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      return NextResponse.json({ error: "download_failed" }, { status: 502 });
    }
    const finalUrl = new URL(res.url);
    if (!isAllowed(finalUrl)) {
      return NextResponse.json({ error: "invalid_url" }, { status: 400 });
    }
    const mimeType = (res.headers.get("content-type") ?? "")
      .split(";")[0]!
      .trim()
      .toLowerCase();
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > 8 * 1024 * 1024) {
      return NextResponse.json({ error: "image_too_large" }, { status: 400 });
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    const saved = await saveCoverBuffer({
      buffer,
      mimeType,
      ownerUserID: session.user.id,
    });
    return NextResponse.json({ ok: true, coverPath: saved.CoverPath });
  } catch (err) {
    const message = err instanceof Error ? err.message : "download_failed";
    const known = message === "invalid_image" || message === "image_too_large";
    return NextResponse.json(
      { error: known ? message : "download_failed" },
      { status: known ? 400 : 502 },
    );
  }
}
