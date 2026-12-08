import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import {
  reviewCatalogChange,
  updateCatalogChangePayload,
} from "@/lib/catalog-approvals";

type RouteContext = { params: Promise<{ changeRequestId: string }> };

const bodySchema = z.object({
  decision: z.enum(["approved", "rejected"]).optional(),
  reviewNote: z.string().max(500).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
  saveOnly: z.boolean().optional(),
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
    if (parsed.data.saveOnly) {
      if (!parsed.data.payload) {
        return NextResponse.json({ error: "invalid_body" }, { status: 400 });
      }
      await updateCatalogChangePayload({
        adminUserID: session.user.id,
        changeRequestID: changeRequestId,
        payload: parsed.data.payload,
      });
      return NextResponse.json({ ok: true, saved: true });
    }

    if (!parsed.data.decision) {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }

    await reviewCatalogChange({
      adminUserID: session.user.id,
      changeRequestID: changeRequestId,
      decision: parsed.data.decision,
      reviewNote: parsed.data.reviewNote,
      payload: parsed.data.payload,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "failed";
    const status =
      message === "forbidden"
        ? 403
        : message === "not_found"
          ? 404
          : message === "invalid_payload" ||
              message === "name_required" ||
              message === "invalid_birth_year" ||
              message === "birth_years_mismatch" ||
              message === "death_before_birth" ||
              message === "invalid_death_date"
            ? 400
            : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
