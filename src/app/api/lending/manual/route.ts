import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { createManualLoan, listManualLoans } from "@/lib/manual-loans";

const createSchema = z.object({
  Direction: z.enum(["out", "in"]),
  BookID: z.string().uuid().optional(),
  BookTitle: z.string().max(300).optional(),
  BookAuthor: z.string().max(300).optional(),
  PersonName: z.string().min(1).max(120),
  PersonContact: z.string().max(200).optional(),
  Note: z.string().max(500).optional(),
  DueAt: z.string().max(40).optional(),
});

const ERROR_STATUS: Record<string, number> = {
  not_found: 404,
  name_required: 400,
  title_required: 400,
  already_lent: 409,
};

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const direction =
    new URL(request.url).searchParams.get("direction") === "in" ? "in" : "out";
  const loans = await listManualLoans(session.user.id, direction);
  return NextResponse.json({ ok: true, loans });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const d = parsed.data;
  try {
    const loan = await createManualLoan({
      ownerUserID: session.user.id,
      direction: d.Direction,
      bookID: d.BookID,
      bookTitle: d.BookTitle,
      bookAuthor: d.BookAuthor,
      personName: d.PersonName,
      personContact: d.PersonContact,
      note: d.Note,
      dueAt: d.DueAt,
    });
    return NextResponse.json({ ok: true, loan });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (ERROR_STATUS[message]) {
      return NextResponse.json({ error: message }, { status: ERROR_STATUS[message] });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}
