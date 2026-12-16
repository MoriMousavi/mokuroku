import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { listShelfBooksForLibrary } from "@/lib/placements";
import {
  addShelf,
  getOwnedSchemeForUser,
  listSchemeShelves,
  reorderShelves,
} from "@/lib/schemes";

type RouteContext = { params: Promise<{ schemeId: string }> };

const bodySchema = z.object({
  name: z.string().min(1).max(120),
});

const reorderSchema = z.object({
  order: z.array(z.string().uuid()).min(1),
});

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { schemeId } = await context.params;
  const owned = await getOwnedSchemeForUser(session.user.id, schemeId);
  if (!owned) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const rows = await listSchemeShelves(schemeId);
  const shelfIDs = rows.map((s) => s.ShelfID);
  const placed = await listShelfBooksForLibrary(owned.LibraryID, shelfIDs);
  const counts: Record<string, number> = {};
  for (const id of shelfIDs) counts[id] = 0;
  for (const book of placed) {
    if (book.ShelfID && counts[book.ShelfID] !== undefined) {
      counts[book.ShelfID]! += 1;
    }
  }
  return NextResponse.json({
    ok: true,
    shelves: rows.map((s) => ({
      ShelfID: s.ShelfID,
      Name: s.Name,
      BookCount: counts[s.ShelfID] ?? 0,
      ViewMode: s.ViewMode ?? "spine",
    })),
    // Client scheme switches reuse this instead of a second books round-trip.
    books: placed.map((b) => ({
      BookID: b.BookID,
      Title: b.Title,
      Author: b.Author,
      Publisher: b.Publisher,
      CoverPath: b.CoverPath,
      CoverColor: b.CoverColor,
      UserRating: b.UserRating,
      MasterpieceTier: b.MasterpieceTier,
      PublisherPhotoPath: b.PublisherPhotoPath,
      ShelfID: b.ShelfID,
      SortOrder: b.SortOrder,
      PageCount: b.PageCount,
      TrimSize: b.TrimSize,
      VolumeNumber: b.VolumeNumber,
      TotalVolumes: b.TotalVolumes,
      ReadingStatus: b.ReadingStatus,
      ReadingProgressPercent: b.ReadingProgressPercent,
    })),
  });
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { schemeId } = await context.params;
  const owned = await getOwnedSchemeForUser(session.user.id, schemeId);
  if (!owned) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = reorderSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const rows = await reorderShelves({
      shelfSchemeID: schemeId,
      orderedShelfIDs: parsed.data.order,
      actorUserID: session.user.id,
    });
    return NextResponse.json({
      ok: true,
      shelves: rows.map((s) => ({
        ShelfID: s.ShelfID,
        Name: s.Name,
        SortOrder: s.SortOrder,
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "reorder_failed";
    if (message === "invalid_order" || message === "not_found") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "reorder_failed" }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { schemeId } = await context.params;
  const owned = await getOwnedSchemeForUser(session.user.id, schemeId);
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
    const shelf = await addShelf({
      shelfSchemeID: schemeId,
      name: parsed.data.name,
      actorUserID: session.user.id,
    });
    return NextResponse.json({
      ok: true,
      shelf: {
        ShelfID: shelf.ShelfID,
        Name: shelf.Name,
        SortOrder: shelf.SortOrder,
        BookCount: 0,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (message === "name_rejected" || message === "name_required") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}
