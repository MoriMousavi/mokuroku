import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { isAdminUser, ensureAdminBootstrap } from "@/lib/admin";
import { submitCatalogChange } from "@/lib/catalog-approvals";
import { catalogWorkSchema } from "@/lib/catalogs/catalog-works";
import {
  getPublisherForUser,
  softDeletePublisher,
  updatePublisher,
} from "@/lib/publishers";

type RouteContext = { params: Promise<{ publisherId: string }> };

const patchSchema = z
  .object({
    name: z.string().min(1).max(300).optional(),
    nameEn: z.string().max(300).optional(),
    notes: z.string().max(2000).optional(),
    userRating: z.number().min(0).max(10).nullable().optional(),
    works: z.array(catalogWorkSchema).max(80).optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.nameEn !== undefined ||
      v.notes !== undefined ||
      v.userRating !== undefined ||
      v.works !== undefined,
    { message: "empty" },
  );

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { publisherId } = await context.params;
  try {
    const publisher = await getPublisherForUser(session.user.id, publisherId);
    if (!publisher) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const isAdmin = await isAdminUser(session.user.id);
    return NextResponse.json({ ok: true, publisher, isAdmin });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "load_failed" }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { publisherId } = await context.params;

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
    await ensureAdminBootstrap().catch(() => undefined);
    const admin = await isAdminUser(session.user.id);
    // Shared core edits (name / Latin name / works) by non-admins go to the approval queue.
    if (
      !admin &&
      (parsed.data.name !== undefined ||
        parsed.data.nameEn !== undefined ||
        parsed.data.works !== undefined)
    ) {
      const queued = await submitCatalogChange({
        actorUserID: session.user.id,
        entityKind: "publisher",
        entityID: publisherId,
        action: "update",
        payload: parsed.data as Record<string, unknown>,
      });
      if (queued.queued) {
        // Still allow personal notes/rating immediately.
        if (
          parsed.data.notes !== undefined ||
          parsed.data.userRating !== undefined
        ) {
          await updatePublisher({
            ownerUserID: session.user.id,
            publisherID: publisherId,
            notes: parsed.data.notes,
            userRating: parsed.data.userRating,
          });
        }
        return NextResponse.json({
          ok: true,
          queued: true,
          ChangeRequestID: queued.ChangeRequestID,
        });
      }
    }
    const publisher = await updatePublisher({
      ownerUserID: session.user.id,
      publisherID: publisherId,
      name: parsed.data.name,
      nameEn: parsed.data.nameEn,
      notes: parsed.data.notes,
      userRating: parsed.data.userRating,
      works: parsed.data.works,
      adminForce: admin,
    });
    return NextResponse.json({ ok: true, publisher });
  } catch (err) {
    const message = err instanceof Error ? err.message : "update_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message === "shared_readonly") {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    if (message === "duplicate_name") {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    if (message === "name_required") {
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

  const { publisherId } = await context.params;

  try {
    await softDeletePublisher(session.user.id, publisherId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "delete_failed";
    if (message === "shared_readonly") {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    if (message === "in_use_by_others") {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    console.error(err);
    return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  }
}