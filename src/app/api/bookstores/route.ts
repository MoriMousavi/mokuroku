import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  ensureBookstoreByNameDetailed,
  findBookstoreByName,
  listBooksByBookstore,
  listBookstoresForUser,
  updateBookstoreFields,
} from "@/lib/bookstores";

const createSchema = z
  .object({
    name: z.string().min(1).max(300),
    notes: z.string().max(2000).optional(),
    address: z.string().max(500).optional(),
    isOnline: z.boolean().optional(),
    isInPerson: z.boolean().optional(),
    userRating: z.number().min(0).max(10).nullable().optional(),
  })
  .refine(
    (v) =>
      v.isOnline === undefined ||
      v.isInPerson === undefined ||
      v.isOnline ||
      v.isInPerson,
    { message: "channel_required" },
  );

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const query = url.searchParams.get("q") ?? undefined;

  try {
    const items = await listBookstoresForUser(session.user.id, query);
    if (url.searchParams.get("withBooks") === "1") {
      const booksByStore = await listBooksByBookstore(session.user.id);
      return NextResponse.json({ ok: true, bookstores: items, booksByStore });
    }
    return NextResponse.json({ ok: true, bookstores: items });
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
    const msg = parsed.error.issues[0]?.message;
    if (msg === "channel_required") {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const { bookstore: row, created } = await ensureBookstoreByNameDetailed({
      actorUserID: session.user.id,
      name: parsed.data.name,
      address: parsed.data.address,
      isOnline: parsed.data.isOnline,
      isInPerson: parsed.data.isInPerson,
    });
    if (
      created ||
      parsed.data.address !== undefined ||
      parsed.data.notes !== undefined ||
      parsed.data.isOnline !== undefined ||
      parsed.data.isInPerson !== undefined ||
      parsed.data.userRating !== undefined
    ) {
      try {
        await updateBookstoreFields({
          ownerUserID: session.user.id,
          bookstoreID: row.BookstoreID,
          address: parsed.data.address,
          notes: parsed.data.notes,
          isOnline: parsed.data.isOnline,
          isInPerson: parsed.data.isInPerson,
          userRating: parsed.data.userRating,
        });
      } catch (err) {
        // Shared reuse: personal notes/rating still apply; core edits may be refused.
        if (!(err instanceof Error && err.message === "shared_readonly")) {
          throw err;
        }
        if (
          parsed.data.notes !== undefined ||
          parsed.data.userRating !== undefined
        ) {
          await updateBookstoreFields({
            ownerUserID: session.user.id,
            bookstoreID: row.BookstoreID,
            notes: parsed.data.notes,
            userRating: parsed.data.userRating,
          });
        }
      }
    }
    const bookstore = await findBookstoreByName(session.user.id, row.Name);
    return NextResponse.json({ ok: true, bookstore, existing: !created });
  } catch (err) {
    const message = err instanceof Error ? err.message : "create_failed";
    if (message === "name_required") {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "create_failed" }, { status: 500 });
  }
}
