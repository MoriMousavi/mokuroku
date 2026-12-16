import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getOwnedLibrary } from "@/lib/libraries";
import { SHELF_SCHEME_KINDS } from "@/lib/db/schema";
import { DEFAULT_SHELF_NAME } from "@/lib/library-defaults";
import { createShelfScheme, listLibrarySchemes } from "@/lib/schemes";
import { takeToken } from "@/lib/rate-limit";

type RouteContext = { params: Promise<{ libraryId: string }> };

const bodySchema = z.object({
  name: z.string().min(1).max(120),
  schemeKind: z.enum(SHELF_SCHEME_KINDS).default("custom"),
  makeDefault: z.boolean().optional(),
  initialShelfName: z.string().min(1).max(120).optional(),
});

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { libraryId } = await context.params;
  const library = await getOwnedLibrary(session.user.id, libraryId);
  if (!library) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const schemes = await listLibrarySchemes(libraryId);
  return NextResponse.json({
    ok: true,
    schemes: schemes.map((s) => ({
      ShelfSchemeID: s.ShelfSchemeID,
      Name: s.Name,
      SchemeKind: s.SchemeKind,
      IsDefault: !!s.IsDefault,
      GridColumns: s.GridColumns ?? 1,
      GridRows: s.GridRows ?? 0,
      UseCoverImageOnSpine: s.UseCoverImageOnSpine ?? true,
    })),
  });
}

export async function POST(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { libraryId } = await context.params;
  const library = await getOwnedLibrary(session.user.id, libraryId);
  if (!library) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const limited = await takeToken(
    `scheme-create:${session.user.id}`,
    30,
    15 * 60 * 1000,
  );
  if (!limited.ok) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSec: limited.retryAfterSec },
      { status: 429 },
    );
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
    // Seed shelf must stay a shelf label — never the layout/scheme name.
    const seedShelfName =
      parsed.data.initialShelfName?.trim() &&
      parsed.data.initialShelfName.trim() !== parsed.data.name.trim()
        ? parsed.data.initialShelfName.trim()
        : DEFAULT_SHELF_NAME;

    const { scheme, shelf } = await createShelfScheme({
      libraryID: libraryId,
      actorUserID: session.user.id,
      name: parsed.data.name,
      schemeKind: parsed.data.schemeKind,
      isDefault: !!parsed.data.makeDefault,
      initialShelfName: seedShelfName,
    });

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
      shelf: { ShelfID: shelf.ShelfID, Name: shelf.Name },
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
