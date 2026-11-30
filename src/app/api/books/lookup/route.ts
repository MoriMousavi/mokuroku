import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { lookupBookMetadata } from "@/lib/book-lookup";
import { takeToken } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const limited = await takeToken(
    `book-lookup:${session.user.id}`,
    40,
    10 * 60 * 1000,
  );
  if (!limited.ok) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSec: limited.retryAfterSec },
      { status: 429 },
    );
  }

  const daily = await takeToken(
    `book-lookup-day:${session.user.id}`,
    400,
    24 * 60 * 60 * 1000,
  );
  if (!daily.ok) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSec: daily.retryAfterSec },
      { status: 429 },
    );
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().slice(0, 200);
  if (q.length < 2) {
    return NextResponse.json({ error: "query_required" }, { status: 400 });
  }

  try {
    const suggestions = await lookupBookMetadata(q);
    return NextResponse.json({ ok: true, suggestions });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "lookup_failed" }, { status: 500 });
  }
}
