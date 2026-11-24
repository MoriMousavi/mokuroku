import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export function coversDir() {
  const dir = path.join(process.cwd(), "data", "covers");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function saveCoverBuffer(params: {
  buffer: Buffer;
  mimeType: string;
}): { CoverPath: string; fileName: string } {
  if (!ALLOWED.has(params.mimeType)) {
    throw new Error("invalid_image");
  }
  if (params.buffer.byteLength > 6 * 1024 * 1024) {
    throw new Error("image_too_large");
  }
  const ext =
    params.mimeType === "image/png"
      ? "png"
      : params.mimeType === "image/webp"
        ? "webp"
        : params.mimeType === "image/gif"
          ? "gif"
          : "jpg";
  const fileName = `${randomUUID()}.${ext}`;
  const full = path.join(coversDir(), fileName);
  fs.writeFileSync(full, params.buffer);
  return { CoverPath: fileName, fileName };
}

export function resolveCoverFile(fileName: string): string | null {
  if (!fileName || fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
    return null;
  }
  const full = path.join(coversDir(), fileName);
  if (!fs.existsSync(full)) return null;
  return full;
}
