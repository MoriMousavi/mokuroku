import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { storedImages } from "@/lib/db/schema";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 6 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/jpeg": "jpg",
};

export async function saveCoverBuffer(params: {
  buffer: Buffer;
  mimeType: string;
}): Promise<{ CoverPath: string; fileName: string }> {
  if (!ALLOWED.has(params.mimeType)) {
    throw new Error("invalid_image");
  }
  if (params.buffer.byteLength > MAX_BYTES) {
    throw new Error("image_too_large");
  }
  const fileName = `${randomUUID()}.${EXTENSIONS[params.mimeType] ?? "jpg"}`;
  const now = new Date().toISOString();
  await db.insert(storedImages).values({
    FileName: fileName,
    MimeType: params.mimeType,
    Data: params.buffer,
    CreatedBy: "upload",
    CreatedDateTime: now,
    ModifiedBy: "upload",
    ModifiedDateTime: now,
  });
  return { CoverPath: fileName, fileName };
}

export async function readCoverFile(
  fileName: string,
): Promise<{ data: Buffer; mimeType: string } | null> {
  if (
    !fileName ||
    fileName.length > 80 ||
    fileName.includes("..") ||
    fileName.includes("/") ||
    fileName.includes("\\")
  ) {
    return null;
  }
  const row = await db
    .select({ Data: storedImages.Data, MimeType: storedImages.MimeType })
    .from(storedImages)
    .where(eq(storedImages.FileName, fileName))
    .limit(1)
    .then((rows) => rows[0]);
  if (!row || !ALLOWED.has(row.MimeType)) return null;
  return { data: row.Data, mimeType: row.MimeType };
}
