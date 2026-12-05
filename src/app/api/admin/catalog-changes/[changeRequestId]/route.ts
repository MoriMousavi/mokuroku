import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import { reviewCatalogChange } from "@/lib/catalog-approvals";

type RouteContext = { params: Promise<{ changeRequestId: string }> };

const bodySchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reviewNote: z.string().max(500).optional(),
});

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!(await isAdminUser(session.user.id))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { changeRequestId } = await context.params;
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  try {
    await reviewCatalogChange({
      adminUserID: session.user.id,
      changeRequestID: changeRequestId,
      decision: parsed.data.decision,
      reviewNote: parsed.data.reviewNote,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "failed";
    const status =
      message === "forbidden" ? 403 : message === "not_found" ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
