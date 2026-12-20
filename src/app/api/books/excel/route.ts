import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  BOOK_EXCEL_MAX_BYTES,
  bookExcelFieldCatalog,
  buildOwnerBooksExcel,
  importOwnerBooksExcel,
} from "@/lib/book-excel";
import { parseBookExcelFieldList } from "@/lib/book-excel-fields";
import { takeToken } from "@/lib/rate-limit";

function unauthorized() {
  return NextResponse.json({ error: "unauthorized" }, { status: 401 });
}

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return unauthorized();
  }

  const url = new URL(request.url);
  if (url.searchParams.get("FieldsOnly") === "1") {
    return NextResponse.json({ ok: true, Fields: bookExcelFieldCatalog() });
  }

  const limited = await takeToken(
    `book-excel-export:${session.user.id}`,
    20,
    15 * 60 * 1000,
  );
  if (!limited.ok) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSec: limited.retryAfterSec },
      { status: 429 },
    );
  }

  const fields = parseBookExcelFieldList(url.searchParams.get("Fields"));
  if (!fields) {
    return NextResponse.json({ error: "invalid_fields" }, { status: 400 });
  }

  try {
    const file = await buildOwnerBooksExcel({
      ownerUserID: session.user.id,
      fields,
    });
    return new NextResponse(new Uint8Array(file.Buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${file.FileName}"`,
        "Cache-Control": "no-store",
        "X-Book-Count": String(file.BookCount),
      },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "export_failed" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id || session.user.mustChangePassword) {
    return unauthorized();
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      const requestHost =
        request.headers.get("x-forwarded-host") ??
        request.headers.get("host") ??
        "";
      if (originHost && requestHost && originHost !== requestHost) {
        return NextResponse.json({ error: "forbidden" }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
  }

  const limited = await takeToken(
    `book-excel-import:${session.user.id}`,
    8,
    15 * 60 * 1000,
  );
  if (!limited.ok) {
    return NextResponse.json(
      { error: "rate_limited", retryAfterSec: limited.retryAfterSec },
      { status: 429 },
    );
  }

  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader) {
    const length = Number(lengthHeader);
    if (Number.isFinite(length) && length > BOOK_EXCEL_MAX_BYTES + 64_000) {
      return NextResponse.json({ error: "file_too_large" }, { status: 413 });
    }
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  const file = form.get("File");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file_required" }, { status: 400 });
  }
  if (file.size <= 0 || file.size > BOOK_EXCEL_MAX_BYTES) {
    return NextResponse.json({ error: "file_too_large" }, { status: 413 });
  }

  const name = file.name.toLowerCase();
  if (!name.endsWith(".xlsx")) {
    return NextResponse.json({ error: "invalid_file" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    const result = await importOwnerBooksExcel({
      ownerUserID: session.user.id,
      buffer,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "import_failed";
    if (
      message === "invalid_file" ||
      message === "empty_sheet" ||
      message === "missing_headers" ||
      message === "too_many_rows" ||
      message === "too_many_columns" ||
      message === "file_too_large"
    ) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error(err);
    return NextResponse.json({ error: "import_failed" }, { status: 500 });
  }
}
