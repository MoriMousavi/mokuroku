import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { applyShelfBookOrders } from "@/lib/placements";

type RouteContext = { params: Promise<{ libraryId: string }> };

const patchSchema = z.object({
  shelves: z
    .array(
      z.object({
        shelfID: z.string().uuid(),
        order: z.array(z.string().uuid()),
      }),
    )
    .min(1),
});

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { libraryId } = await context.params;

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
    // Ownership is enforced inside applyShelfBookOrders (library + shelves + books).
    await applyShelfBookOrders({
      libraryID: libraryId,
      actorUserID: session.user.id,
      shelves: parsed.data.shelves,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "reorder_failed";
    if (message === "invalid_shelf" || message === "not_found") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "reorder_failed" }, { status: 500 });
  }
}
