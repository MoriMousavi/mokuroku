import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  ensurePublisherByNameDetailed,
  listPublishersForUser,
  updatePublisher,
} from "@/lib/publishers";

const createSchema = z.object({
  name: z.string().min(1).max(300),
  notes: z.string().max(2000).optional(),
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
    const { publisher: matched, created } =
      await ensurePublisherByNameDetailed({
        actorUserID: session.user.id,
        name: parsed.data.name,
      });
    const publisher = await updatePublisher({
      ownerUserID: session.user.id,
      publisherID: matched.PublisherID,
      notes: parsed.data.notes,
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