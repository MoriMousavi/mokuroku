import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { LIBRARY_ACCESS_LEVELS, libraries as librariesTable } from "@/lib/db/schema";
import {
  getOwnedLibrary,
  renameLibrary,
  setDefaultLibrary,
  softDeleteLibrary,
} from "@/lib/libraries";

type RouteContext = { params: Promise<{ libraryId: string }> };

const bodySchema = z
  .object({
    name: z.string().min(1).max(120).optional(),
    makeDefault: z.boolean().optional(),
    accessLevel: z.enum(LIBRARY_ACCESS_LEVELS).optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.makeDefault === true ||
      v.accessLevel !== undefined,
    { message: "empty" },
  );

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

  return NextResponse.json({
    ok: true,
    library: {
      LibraryID: library.LibraryID,
      Name: library.Name,
      AccessLevel: library.AccessLevel,
      IsDefault: !!library.IsDefault,
    },
  });
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { libraryId } = await context.params;
  const owned = await getOwnedLibrary(session.user.id, libraryId);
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
    let library = owned;
    if (parsed.data.name) {
      library = await renameLibrary({
        libraryID: libraryId,
        ownerUserID: session.user.id,
        name: parsed.data.name,
      });
    }
    if (parsed.data.makeDefault) {
      library = await setDefaultLibrary({
        libraryID: libraryId,
        ownerUserID: session.user.id,
      });
    }
    if (parsed.data.accessLevel !== undefined) {
      const now = new Date().toISOString();
      await db
        .update(librariesTable)
        .set({
          AccessLevel: parsed.data.accessLevel,
          ModifiedBy: session.user.id,
          ModifiedDateTime: now,
        })
        .where(eq(librariesTable.LibraryID, libraryId));
      library = { ...library, AccessLevel: parsed.data.accessLevel };
    }

    return NextResponse.json({
      ok: true,
      library: {
        LibraryID: library.LibraryID,
        Name: library.Name,
        AccessLevel: library.AccessLevel,
        IsDefault: !!library.IsDefault,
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

export async function DELETE(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { libraryId } = await context.params;
  try {
    await softDeleteLibrary({
      libraryID: libraryId,
      ownerUserID: session.user.id,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "delete_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message === "last_library") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
}
