import { randomUUID } from "node:crypto";
import { and, eq, or } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  books,
  bookstores,
  libraries,
  people,
  publishers,
  storedImages,
} from "@/lib/db/schema";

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
  ownerUserID: string;
}): Promise<{ CoverPath: string; fileName: string }> {
  if (!ALLOWED.has(params.mimeType)) {
    throw new Error("invalid_image");
  }
  if (params.buffer.byteLength > MAX_BYTES) {
    throw new Error("image_too_large");
  }
  if (!params.ownerUserID) {
    throw new Error("owner_required");
  }
  const fileName = `${randomUUID()}.${EXTENSIONS[params.mimeType] ?? "jpg"}`;
  const now = new Date().toISOString();
  await db.insert(storedImages).values({
    FileName: fileName,
    MimeType: params.mimeType,
    Data: params.buffer,
    OwnerUserID: params.ownerUserID,
    CreatedBy: params.ownerUserID,
    CreatedDateTime: now,
    ModifiedBy: params.ownerUserID,
    ModifiedDateTime: now,
  });
  return { CoverPath: fileName, fileName };
}

export async function userCanAccessStoredImage(
  userId: string,
  fileName: string,
): Promise<boolean> {
  if (
    !fileName ||
    fileName.length > 80 ||
    fileName.includes("..") ||
    fileName.includes("/") ||
    fileName.includes("\\")
  ) {
    return false;
  }

  const ownedImage = await db
    .select({ FileName: storedImages.FileName })
    .from(storedImages)
    .where(
      and(eq(storedImages.FileName, fileName), eq(storedImages.OwnerUserID, userId)),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (ownedImage) return true;

  const bookHit = await db
    .select({ BookID: books.BookID })
    .from(books)
    .innerJoin(libraries, eq(libraries.LibraryID, books.LibraryID))
    .where(
      and(
        eq(books.CoverPath, fileName),
        eq(books.IsActive, true),
        eq(libraries.IsActive, true),
        or(
          eq(libraries.OwnerUserID, userId),
          eq(libraries.AccessLevel, "public"),
        ),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (bookHit) return true;

  const personHit = await db
    .select({ PersonID: people.PersonID })
    .from(people)
    .where(
      and(
        eq(people.PhotoPath, fileName),
        eq(people.OwnerUserID, userId),
        eq(people.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (personHit) return true;

  const publisherHit = await db
    .select({ PublisherID: publishers.PublisherID })
    .from(publishers)
    .where(
      and(
        eq(publishers.PhotoPath, fileName),
        eq(publishers.OwnerUserID, userId),
        eq(publishers.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  if (publisherHit) return true;

  const bookstoreHit = await db
    .select({ BookstoreID: bookstores.BookstoreID })
    .from(bookstores)
    .where(
      and(
        eq(bookstores.PhotoPath, fileName),
        eq(bookstores.OwnerUserID, userId),
        eq(bookstores.IsActive, true),
      ),
    )
    .limit(1)
    .then((rows) => rows[0]);
  return Boolean(bookstoreHit);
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
