import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  createLendingRequest,
  listIncomingLending,
  listOutgoingLending,
} from "@/lib/lending";

const createSchema = z.object({
  bookID: z.string().uuid(),
  message: z.string().max(500).optional(),
});

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const dir = url.searchParams.get("dir") ?? "out";

  try {
    const requests =
      dir === "in"
        ? await listIncomingLending(session.user.id)
        : await listOutgoingLending(session.user.id);
    return NextResponse.json({ ok: true, requests });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const requestRow = await createLendingRequest({
      borrowerUserID: session.user.id,
      bookID: parsed.data.bookID,
      message: parsed.data.message,
    });
    return NextResponse.json({
      ok: true,
      request: {
        LendingRequestID: requestRow.LendingRequestID,
        Status: requestRow.Status,
        BookID: requestRow.BookID,
        LibraryID: requestRow.LibraryID,
        Message: requestRow.Message,
        RequestedAt: requestRow.RequestedAt,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (
      message === "not_found" ||
      message === "own_book" ||
      message === "already_open" ||
      message === "request_cap" ||
      message === "approved_cap"
    ) {
      const status =
        message === "not_found" ? 404 : message === "own_book" ? 400 : 409;
      return NextResponse.json({ error: message }, { status });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}