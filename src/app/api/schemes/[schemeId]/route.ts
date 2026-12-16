import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  getOwnedSchemeForUser,
  renameScheme,
  setDefaultScheme,
  updateSchemeGrid,
} from "@/lib/schemes";

type RouteContext = { params: Promise<{ schemeId: string }> };

const bodySchema = z
  .object({
    name: z.string().min(1).max(120).optional(),
    makeDefault: z.boolean().optional(),
    gridColumns: z.number().int().min(1).max(6).optional(),
    gridRows: z.number().int().min(0).max(8).optional(),
    useCoverImageOnSpine: z.boolean().optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.makeDefault === true ||
      v.gridColumns !== undefined ||
      v.gridRows !== undefined ||
      v.useCoverImageOnSpine !== undefined,
    { message: "empty" },
  );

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

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    let scheme = owned;
    if (parsed.data.name) {
      scheme = await renameScheme({
        shelfSchemeID: schemeId,
        name: parsed.data.name,
        actorUserID: session.user.id,
      });
    }
    if (parsed.data.makeDefault) {
      scheme = await setDefaultScheme({
        libraryID: owned.LibraryID,
        shelfSchemeID: schemeId,
        actorUserID: session.user.id,
      });
    }
    if (
      parsed.data.gridColumns !== undefined ||
      parsed.data.gridRows !== undefined ||
      parsed.data.useCoverImageOnSpine !== undefined
    ) {
      scheme = await updateSchemeGrid({
        shelfSchemeID: schemeId,
        actorUserID: session.user.id,
        gridColumns: parsed.data.gridColumns,
        gridRows: parsed.data.gridRows,
        useCoverImageOnSpine: parsed.data.useCoverImageOnSpine,
      });
    }

    return NextResponse.json({
      ok: true,
      scheme: {
        ShelfSchemeID: scheme.ShelfSchemeID,
        Name: scheme.Name,
        SchemeKind: scheme.SchemeKind,
        IsDefault: !!scheme.IsDefault,
        GridColumns: scheme.GridColumns ?? 1,
        GridRows: scheme.GridRows ?? 0,
        UseCoverImageOnSpine: scheme.UseCoverImageOnSpine ?? true,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (
      message === "name_rejected" ||
      message === "name_required" ||
      message === "not_found"
    ) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}
