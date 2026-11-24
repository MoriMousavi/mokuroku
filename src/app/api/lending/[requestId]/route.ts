import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { decideLendingRequest } from "@/lib/lending";

type RouteContext = { params: Promise<{ requestId: string }> };

const patchSchema = z.object({
  decision: z.enum(["approved", "rejected", "returned", "cancelled"]),
  ownerNote: z.string().max(500).optional(),
});

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { requestId } = await context.params;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const requestRow = await decideLendingRequest({
      actorUserID: session.user.id,
      requestID: requestId,
      decision: parsed.data.decision,
      ownerNote: parsed.data.ownerNote,
    });
    return NextResponse.json({
      ok: true,
      request: {
        LendingRequestID: requestRow.LendingRequestID,
        Status: requestRow.Status,
        OwnerNote: requestRow.OwnerNote,
        DecidedAt: requestRow.DecidedAt,
        ReturnedAt: requestRow.ReturnedAt,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message === "forbidden" || message === "invalid_status") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    if (message === "approved_cap") {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}