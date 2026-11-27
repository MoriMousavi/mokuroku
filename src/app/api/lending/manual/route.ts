import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { createManualLoan, listManualLoans } from "@/lib/manual-loans";

const createSchema = z.object({
  bookID: z.string().uuid(),
  borrowerName: z.string().min(1).max(120),
  borrowerContact: z.string().max(200).optional(),
  note: z.string().max(500).optional(),
  dueAt: z.string().max(40).optional(),
});

export async function GET() {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const loans = await listManualLoans(session.user.id);
  return NextResponse.json({ ok: true, loans });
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
    const loan = await createManualLoan({
      ownerUserID: session.user.id,
      ...parsed.data,
    });
    return NextResponse.json({ ok: true, loan });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message === "name_required") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    if (message === "already_lent") {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}