import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { isAdminUser, ensureAdminBootstrap } from "@/lib/admin";
import { submitCatalogChange } from "@/lib/catalog-approvals";
import { catalogWorkSchema } from "@/lib/catalogs/catalog-works";
import {
  ensurePublisherByNameDetailed,
  listPublishersForUser,
  updatePublisher,
} from "@/lib/publishers";

const createSchema = z.object({
  name: z.string().min(1).max(300),
  nameEn: z.string().max(300).optional(),
  notes: z.string().max(2000).optional(),
  works: z.array(catalogWorkSchema).max(80).optional(),
  userRating: z.number().min(0).max(10).nullable().optional(),
});

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const query = url.searchParams.get("q") ?? undefined;

  try {
    const publishers = await listPublishersForUser(session.user.id, query);
    return NextResponse.json({ ok: true, publishers });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    await ensureAdminBootstrap().catch(() => undefined);
    const admin = await isAdminUser(session.user.id);
    if (!admin) {
      const queued = await submitCatalogChange({
        actorUserID: session.user.id,
        entityKind: "publisher",
        action: "create",
        payload: parsed.data as Record<string, unknown>,
      });
      if (queued.queued) {
        return NextResponse.json({
          ok: true,
          queued: true,
          ChangeRequestID: queued.ChangeRequestID,
        });
      }
    }
    const { publisher: matched, created } =
      await ensurePublisherByNameDetailed({
        actorUserID: session.user.id,
        name: parsed.data.name,
        nameEn: parsed.data.nameEn,
      });
    const publisher = await updatePublisher({
      ownerUserID: session.user.id,
      publisherID: matched.PublisherID,
      nameEn: parsed.data.nameEn,
      notes: parsed.data.notes,
      works: parsed.data.works,
      userRating: parsed.data.userRating,
      adminForce: admin,
    });
    return NextResponse.json({ ok: true, publisher, existing: !created });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (message === "name_required") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}