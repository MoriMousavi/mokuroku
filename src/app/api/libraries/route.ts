import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { createLibrary } from "@/lib/libraries";
import { LIBRARY_ACCESS_LEVELS } from "@/lib/db/schema";
import { takeToken } from "@/lib/rate-limit";

const bodySchema = z.object({
  name: z.string().min(1).max(120),
  accessLevel: z.enum(LIBRARY_ACCESS_LEVELS).default("private"),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const limited = await takeToken(`lib-create:${session.user.id}`, 20, 15 * 60 * 1000);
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
    const { library, scheme, shelf } = await createLibrary({
      ownerUserID: session.user.id,
      name: parsed.data.name,
      accessLevel: parsed.data.accessLevel,
      isDefault: false,
    });

    return NextResponse.json({
      ok: true,
      library: {
        LibraryID: library.LibraryID,
        Name: library.Name,
        AccessLevel: library.AccessLevel,
        IsDefault: library.IsDefault,
      },
      scheme: {
        ShelfSchemeID: scheme.ShelfSchemeID,
        Name: scheme.Name,
        SchemeKind: scheme.SchemeKind,
        IsDefault: scheme.IsDefault,
      },
      shelf: {
        ShelfID: shelf.ShelfID,
        Name: shelf.Name,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (message === "name_rejected") {
      return NextResponse.json({ error: "name_rejected" }, { status: 400 });
    }
    if (message === "name_required") {
      return NextResponse.json({ error: "name_required" }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}
