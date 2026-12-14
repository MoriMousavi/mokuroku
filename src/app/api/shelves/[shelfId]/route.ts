import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  getOwnedShelfForUser,
  renameShelf,
  softDeleteShelf,
  updateShelfPresentation,
} from "@/lib/schemes";

type RouteContext = { params: Promise<{ shelfId: string }> };

const bodySchema = z
  .object({
    name: z.string().min(1).max(120).optional(),
    viewMode: z.enum(["spine", "list"]).optional(),
  })
  .refine((v) => v.name !== undefined || v.viewMode !== undefined, {
    message: "empty",
  });

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { shelfId } = await context.params;
  const owned = await getOwnedShelfForUser(session.user.id, shelfId);
  if (!owned) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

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
    let shelf = owned.shelf;
    if (parsed.data.name !== undefined) {
      shelf = await renameShelf({
        shelfID: shelfId,
        name: parsed.data.name,
        actorUserID: session.user.id,
      });
    }
    if (parsed.data.viewMode !== undefined) {
      shelf = await updateShelfPresentation({
        shelfID: shelfId,
        actorUserID: session.user.id,
        viewMode: parsed.data.viewMode,
      });
    }
    return NextResponse.json({
      ok: true,
      shelf: {
        ShelfID: shelf.ShelfID,
        Name: shelf.Name,
        ViewMode: shelf.ViewMode,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (
      message === "name_rejected" ||
      message === "name_required" ||
      message === "locked" ||
      message === "not_found"
    ) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { shelfId } = await context.params;
  try {
    await softDeleteShelf({
      shelfID: shelfId,
      actorUserID: session.user.id,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "delete_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    if (message === "last_shelf" || message === "locked") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
}
