import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  captureStudy,
  createStudyItem,
  deleteStudyItem,
  getBookStudy,
  reorderStudyItems,
  updateStudyItem,
  type StudyKind,
} from "@/lib/book-study";

type RouteContext = { params: Promise<{ bookId: string }> };

const kindSchema = z.enum(["entries", "notes", "quotes", "characters"]);

const linkSchema = z.object({ kind: kindSchema, id: z.string().uuid() });
const pageSchema = z.string().max(20).optional();

const itemSchema = z.object({
  title: z.string().max(200).optional(),
  entryType: z.string().max(40).optional(),
  parentID: z.union([z.string().uuid(), z.null()]).optional(),
  chapterNumber: z.string().max(20).optional(),
  pageFrom: pageSchema,
  pageTo: pageSchema,
  description: z.string().max(8000).optional(),
  quoteType: z.string().max(20).optional(),
  elementType: z.string().max(20).optional(),
  links: z.array(linkSchema).max(200).optional(),
  summary: z.string().max(8000).optional(),
  notes: z.string().max(8000).optional(),
  body: z.string().max(8000).optional(),
  noteType: z.string().max(30).optional(),
  entryID: z.union([z.string().uuid(), z.null()]).optional(),
  text: z.string().max(8000).optional(),
  pageNumber: z.string().max(20).optional(),
  personalNote: z.string().max(4000).optional(),
  name: z.string().max(120).optional(),
  alternateName: z.string().max(120).optional(),
  gender: z.string().max(20).optional(),
  age: z.string().max(40).optional(),
  nationality: z.string().max(8).optional(),
  residence: z.string().max(120).optional(),
  occupation: z.string().max(120).optional(),
  role: z.string().max(20).optional(),
});

const captureSchema = z.object({
  scope: z.enum(["book", "node", "new"]),
  entryID: z.union([z.string().uuid(), z.null()]).optional(),
  newNode: z
    .object({
      title: z.string().max(200).optional(),
      entryType: z.string().max(40).optional(),
      chapterNumber: z.string().max(20).optional(),
      pageFrom: pageSchema,
      pageTo: pageSchema,
      summary: z.string().max(8000).optional(),
    })
    .optional(),
  pageFrom: pageSchema,
  pageTo: pageSchema,
  about: z
    .object({
      title: z.string().max(200).optional(),
      entryType: z.string().max(40).optional(),
      summary: z.string().max(8000).optional(),
    })
    .optional(),
  note: z
    .object({
      family: z.enum(["notes", "quotes"]),
      type: z.string().max(20).optional(),
      title: z.string().max(200).optional(),
      text: z.string().max(8000).optional(),
      description: z.string().max(8000).optional(),
    })
    .optional(),
  elementIDs: z.array(z.string().uuid()).max(100).optional(),
});

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), kind: kindSchema, item: itemSchema }),
  z.object({
    action: z.literal("update"),
    kind: kindSchema,
    itemID: z.string().uuid(),
    item: itemSchema,
  }),
  z.object({
    action: z.literal("delete"),
    kind: kindSchema,
    itemID: z.string().uuid(),
  }),
  z.object({ action: z.literal("capture"), capture: captureSchema }),
  z.object({
    action: z.literal("reorder"),
    kind: kindSchema,
    orderedIDs: z.array(z.string().uuid()).max(500),
  }),
]);

const CLIENT_ERRORS = new Set([
  "title_required",
  "body_required",
  "text_required",
  "invalid_entry",
  "invalid_parent",
]);

export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { bookId } = await context.params;
  try {
    const study = await getBookStudy(session.user.id, bookId);
    return NextResponse.json({ ok: true, ...study });
  } catch (err) {
    if (err instanceof Error && err.message === "not_found") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    console.error(err);
    return NextResponse.json({ error: "study_failed" }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { bookId } = await context.params;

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
  const data = parsed.data;
  const userID = session.user.id;

  try {
    if (data.action === "capture") {
      const created = await captureStudy({
        userID,
        bookID: bookId,
        input: data.capture,
      });
      const study = await getBookStudy(userID, bookId);
      return NextResponse.json({ ok: true, created, ...study });
    }
    const kind = data.kind as StudyKind;
    if (data.action === "create") {
      await createStudyItem({ userID, bookID: bookId, kind, input: data.item });
    } else if (data.action === "update") {
      await updateStudyItem({
        userID,
        bookID: bookId,
        kind,
        itemID: data.itemID,
        input: data.item,
      });
    } else if (data.action === "delete") {
      await deleteStudyItem({
        userID,
        bookID: bookId,
        kind,
        itemID: data.itemID,
      });
    } else {
      await reorderStudyItems({
        userID,
        bookID: bookId,
        kind,
        orderedIDs: data.orderedIDs,
      });
    }
    const study = await getBookStudy(userID, bookId);
    return NextResponse.json({ ok: true, ...study });
  } catch (err) {
    const message = err instanceof Error ? err.message : "study_failed";
    if (message === "not_found") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (CLIENT_ERRORS.has(message)) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "study_failed" }, { status: 500 });
  }
}
