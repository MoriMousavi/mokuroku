import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  attachWorkVolume,
  completeWorkVolumes,
  getOwnedBookForUser,
  listWorkVolumes,
} from "@/lib/books";

type RouteContext = { params: Promise<{ bookId: string }> };

const bodySchema = z.object({
  totalVolumes: z.string().max(40).optional(),
  attachBookID: z.string().uuid().optional(),
  volumeNumber: z.string().max(40).optional(),
  currentVolumeNumber: z.string().max(40).optional(),
});

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { bookId } = await context.params;
  const owned = await getOwnedBookForUser(session.user.id, bookId);
  if (!owned) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const volumes = await listWorkVolumes(session.user.id, bookId);
  return NextResponse.json({ ok: true, volumes });
}

export async function POST(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { bookId } = await context.params;
  const owned = await getOwnedBookForUser(session.user.id, bookId);
  if (!owned) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  try {
    const volumes = parsed.data.attachBookID
      ? await attachWorkVolume({
          actorUserID: session.user.id,
          bookID: bookId,
          attachBookID: parsed.data.attachBookID,
          volumeNumber: parsed.data.volumeNumber,
          currentVolumeNumber: parsed.data.currentVolumeNumber,
          totalVolumes: parsed.data.totalVolumes,
        })
      : await completeWorkVolumes({
          actorUserID: session.user.id,
          bookID: bookId,
          totalVolumes: parsed.data.totalVolumes,
        });
    return NextResponse.json({ ok: true, volumes });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message === "invalid_volumes") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}
