import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getPlaceUsageMap } from "@/lib/place-usage";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const kindRaw = url.searchParams.get("kind") ?? "country";
  const kind = kindRaw === "city" ? "city" : "country";

  try {
    const usage = await getPlaceUsageMap(kind);
    return NextResponse.json({ ok: true, usage });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}
