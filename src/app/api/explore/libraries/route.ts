import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listPublicLibraries } from "@/lib/explore";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const libraries = await listPublicLibraries();
    return NextResponse.json({ ok: true, libraries });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}