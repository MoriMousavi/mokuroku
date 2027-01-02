import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { listDeletedBooksForUser } from "@/lib/books";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const books = await listDeletedBooksForUser(session.user.id);
    return NextResponse.json({ ok: true, books });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}
