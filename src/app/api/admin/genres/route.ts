import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { ensureAdminBootstrap, isAdminUser } from "@/lib/admin";
import {
  createGenre,
  createGenreGroup,
  listGenreCatalog,
} from "@/lib/genres";

const createGenreBody = z.object({
  kind: z.literal("genre").optional(),
  genreGroupID: z.string().min(1).max(80),
  title: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  isActive: z.boolean().optional(),
});

const createGroupBody = z.object({
  kind: z.literal("group"),
  title: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  isActive: z.boolean().optional(),
});

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }
  await ensureAdminBootstrap().catch(() => undefined);
  if (!(await isAdminUser(session.user.id))) {
    return { error: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  return { session };
}

export async function GET() {
  const gate = await requireAdmin();
  if ("error" in gate && gate.error) return gate.error;

  try {
    const groups = await listGenreCatalog({ includeInactive: true });
    return NextResponse.json({ groups });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const gate = await requireAdmin();
  if ("error" in gate && gate.error) return gate.error;
  const userID = gate.session!.user!.id!;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const asGroup = createGroupBody.safeParse(json);
  if (asGroup.success) {
    try {
      const group = await createGenreGroup({
        actorUserID: userID,
        title: asGroup.data.title,
        description: asGroup.data.description,
        isActive: asGroup.data.isActive,
      });
      return NextResponse.json({ ok: true, group });
    } catch (err) {
      const message = err instanceof Error ? err.message : "create_failed";
      if (message === "title_required") {
        return NextResponse.json({ error: message }, { status: 400 });
      }
      console.error(err);
      return NextResponse.json({ error: "create_failed" }, { status: 500 });
    }
  }

  const asGenre = createGenreBody.safeParse(json);
  if (!asGenre.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const genre = await createGenre({
      actorUserID: userID,
      genreGroupID: asGenre.data.genreGroupID,
      title: asGenre.data.title,
      description: asGenre.data.description,
      isActive: asGenre.data.isActive,
    });
    return NextResponse.json({ ok: true, genre });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (message === "title_required" || message === "group_not_found") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}
