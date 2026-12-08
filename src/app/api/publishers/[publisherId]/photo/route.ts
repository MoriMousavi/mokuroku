import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";
import { saveCoverBuffer } from "@/lib/covers";
import {
  getOwnedPublisher,
  getSharedPublisher,
  updatePublisher,
} from "@/lib/publishers";

type RouteContext = { params: Promise<{ publisherId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { publisherId } = await context.params;
  const admin = await isAdminUser(session.user.id);
  const owned = await getOwnedPublisher(session.user.id, publisherId);
  const target = owned ?? (admin ? await getSharedPublisher(publisherId) : null);
  if (!target) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file_required" }, { status: 400 });
  }

  const mimeType = file.type || "image/jpeg";
  const buffer = Buffer.from(await file.arrayBuffer());

  let photoPath: string;
  try {
    photoPath = (
      await saveCoverBuffer({
        buffer,
        mimeType,
        ownerUserID: session.user.id,
      })
    ).CoverPath;
  } catch (err) {
    const message = err instanceof Error ? err.message : "invalid_image";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    const publisher = await updatePublisher({
      ownerUserID: session.user.id,
      publisherID: publisherId,
      photoPath,
      adminForce: admin,
    });
    return NextResponse.json({ ok: true, publisher, photoPath });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "update_failed" }, { status: 500 });
  }
}
