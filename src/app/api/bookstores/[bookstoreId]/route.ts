import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { updateBookstoreFields } from "@/lib/bookstores";

type RouteContext = { params: Promise<{ bookstoreId: string }> };

const patchSchema = z
  .object({
    notes: z.string().max(2000).optional(),
    address: z.string().max(500).optional(),
    isOnline: z.boolean().optional(),
    isInPerson: z.boolean().optional(),
    userRating: z.number().min(0).max(10).nullable().optional(),
  })
  .refine(
    (v) =>
      v.notes !== undefined ||
      v.address !== undefined ||
      v.isOnline !== undefined ||
      v.isInPerson !== undefined ||
      v.userRating !== undefined,
    { message: "empty" },
  )
  .refine(
    (v) => {
      if (v.isOnline === undefined && v.isInPerson === undefined) return true;
      const online = v.isOnline ?? false;
      const inPerson = v.isInPerson ?? false;
      // When both flags are explicitly present, require at least one.
      if (v.isOnline !== undefined && v.isInPerson !== undefined) {
        return online || inPerson;
      }
      return true;
    },
    { message: "channel_required" },
  );

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { bookstoreId } = await context.params;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message;
    if (msg === "channel_required") {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const bookstore = await updateBookstoreFields({
      ownerUserID: session.user.id,
      bookstoreID: bookstoreId,
      notes: parsed.data.notes,
      address: parsed.data.address,
      isOnline: parsed.data.isOnline,
      isInPerson: parsed.data.isInPerson,
      userRating: parsed.data.userRating,
    });
    return NextResponse.json({ ok: true, bookstore });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message === "shared_readonly") {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}
