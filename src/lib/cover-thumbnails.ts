import * as nodeModule from "node:module";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { storedImages, storedImageThumbnails } from "@/lib/db/schema";

type CoverFile = { data: Buffer; mimeType: string };

type SharpMetadata = {
  format?: string;
  width?: number;
  height?: number;
  pages?: number;
  orientation?: number;
};

interface SharpPipeline {
  metadata(): Promise<SharpMetadata>;
  rotate(): SharpPipeline;
  resize(width: number, height: number, options: { fit: "fill"; withoutEnlargement: boolean }): SharpPipeline;
  toColourspace(space: string): SharpPipeline;
  webp(options: { quality: number; alphaQuality: number; smartSubsample: boolean; effort: number }): SharpPipeline;
  timeout(options: { seconds: number }): SharpPipeline;
  toBuffer(): Promise<Buffer>;
}

type SharpFactory = (
  input: Buffer,
  options: { limitInputPixels: number; failOn: "error" },
) => SharpPipeline;

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

// The largest catalog cover is 148 × 222 CSS pixels. Keep enough pixels to
// cover that area at more than 4× density, including when the image is cropped.
const MIN_WIDTH = 720;
const MIN_HEIGHT = 1080;
const MAX_CONCURRENT = 2;

let sharpFactory: SharpFactory | null = null;

function loadSharp(): SharpFactory | null {
  if (sharpFactory) return sharpFactory;
  try {
    // Resolve at runtime so bundlers do not try to bundle the optional native module.
    const nodeProcess = process as NodeJS.Process & {
      getBuiltinModule?: (id: string) => unknown;
    };
    const moduleApi = (nodeProcess.getBuiltinModule?.("node:module") ??
      nodeModule) as Pick<typeof nodeModule, "createRequire">;
    const runtimeRequire = moduleApi.createRequire(
      path.join(/*turbopackIgnore: true*/ process.cwd(), "package.json"),
    );
    let loaded: unknown;
    try {
      loaded = runtimeRequire("sharp");
    } catch {
      // pnpm installs sharp beside Next.js rather than at the project root.
      const nextRequire = moduleApi.createRequire(
        runtimeRequire.resolve("next/package.json"),
      );
      loaded = nextRequire("sharp");
    }
    const candidate =
      typeof loaded === "function"
        ? loaded
        : (loaded as { default?: unknown } | null)?.default;
    if (typeof candidate === "function") {
      sharpFactory = candidate as SharpFactory;
    }
  } catch {
    // Sharp is optional; callers serve the original image when it is unavailable.
  }
  return sharpFactory;
}

function isAnimatedPng(data: Buffer): boolean {
  if (
    data.length < 8 ||
    data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
  ) {
    return false;
  }
  let offset = 8;
  while (offset + 8 <= data.length) {
    const length = data.readUInt32BE(offset);
    if (data.toString("ascii", offset + 4, offset + 8) === "acTL") return true;
    offset += 12 + length;
  }
  return false;
}

function preserveOriginal(file: CoverFile): boolean {
  const { data, mimeType } = file;
  // Serving every GIF unchanged preserves animation and the original encoding.
  if (mimeType === "image/gif" || data.subarray(0, 3).toString("ascii") === "GIF") {
    return true;
  }
  if (isAnimatedPng(data)) return true;
  return (
    data.length > 20 &&
    data.toString("ascii", 0, 4) === "RIFF" &&
    data.toString("ascii", 8, 12) === "WEBP" &&
    data.toString("ascii", 12, 16) === "VP8X" &&
    (data[20]! & 0x02) !== 0
  );
}

async function generateThumbnail(sharp: SharpFactory, file: CoverFile): Promise<Buffer | null> {
  if (preserveOriginal(file)) return null;
  const input = () => sharp(file.data, { limitInputPixels: 40_000_000, failOn: "error" });
  const metadata = await input().metadata();
  if (
    !metadata.width ||
    !metadata.height ||
    !["jpeg", "png", "webp"].includes(metadata.format ?? "") ||
    (metadata.pages ?? 1) > 1
  ) {
    return null;
  }
  const swap = (metadata.orientation ?? 1) >= 5;
  const width = swap ? metadata.height : metadata.width;
  const height = swap ? metadata.width : metadata.height;
  const scale = Math.min(1, Math.max(MIN_WIDTH / width, MIN_HEIGHT / height));
  const pipeline = input().rotate();
  if (scale < 1) {
    pipeline.resize(
      Math.min(width, Math.ceil(width * scale)),
      Math.min(height, Math.ceil(height * scale)),
      { fit: "fill", withoutEnlargement: true },
    );
  }
  const thumbnail = await pipeline
    .toColourspace("srgb")
    .webp({ quality: 90, alphaQuality: 100, smartSubsample: true, effort: 4 })
    .timeout({ seconds: 10 })
    .toBuffer();
  return thumbnail.byteLength < file.data.byteLength ? thumbnail : null;
}

let active = 0;
const waiting: Array<() => void> = [];

async function withGenerationSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active < MAX_CONCURRENT) {
    active += 1;
  } else {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  try {
    return await fn();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active -= 1;
  }
}

async function readOriginal(fileName: string): Promise<CoverFile | null> {
  const row = await db
    .select({ Data: storedImages.Data, MimeType: storedImages.MimeType })
    .from(storedImages)
    .where(eq(storedImages.FileName, fileName))
    .limit(1)
    .then((rows) => rows[0]);
  if (!row || !ALLOWED.has(row.MimeType)) return null;
  return { data: row.Data, mimeType: row.MimeType };
}

const inflight = new Map<string, Promise<CoverFile | null>>();

async function findThumbnail(fileName: string) {
  return db
    .select({
      Data: storedImageThumbnails.Data,
      MimeType: storedImages.MimeType,
    })
    .from(storedImageThumbnails)
    .innerJoin(storedImages, eq(storedImages.FileName, storedImageThumbnails.FileName))
    .where(eq(storedImageThumbnails.FileName, fileName))
    .limit(1)
    .then((rows) => rows[0]);
}

async function createAndStore(
  fileName: string,
  uploaded?: CoverFile,
): Promise<CoverFile | null> {
  return withGenerationSlot(async () => {
    const original = uploaded ?? (await readOriginal(fileName));
    if (!original) return null;
    let thumbnail: Buffer | null = null;
    if (!preserveOriginal(original)) {
      const sharp = loadSharp();
      if (!sharp) return original;
      try {
        thumbnail = await generateThumbnail(sharp, original);
      } catch (error) {
        // A timeout may be transient; retry on a later request.
        if (error instanceof Error && /timeout/i.test(error.message)) {
          return original;
        }
        // Remember unreadable images too, so repeated requests serve the original
        // without repeatedly attempting the same conversion.
        thumbnail = null;
      }
    }
    try {
      const now = new Date().toISOString();
      await db
        .insert(storedImageThumbnails)
        .values({
          FileName: fileName,
          Data: thumbnail,
          CreatedBy: "system",
          CreatedDateTime: now,
          ModifiedBy: "system",
          ModifiedDateTime: now,
        })
        .onConflictDoNothing();
    } catch (error) {
      console.error("[mokuroku] could not store cover thumbnail", error);
    }
    return thumbnail ? { data: thumbnail, mimeType: "image/webp" } : original;
  });
}

function getOrCreate(fileName: string, uploaded?: CoverFile): Promise<CoverFile | null> {
  const existing = inflight.get(fileName);
  if (existing) return existing;
  const promise = createAndStore(fileName, uploaded).finally(() => {
    inflight.delete(fileName);
  });
  inflight.set(fileName, promise);
  return promise;
}

/** Best-effort generation after an upload; never causes the upload to fail. */
export async function createUploadedCoverThumbnail(
  fileName: string,
  file: CoverFile,
): Promise<void> {
  try {
    await getOrCreate(fileName, file);
  } catch (error) {
    console.error("[mokuroku] could not create cover thumbnail", error);
  }
}

/** Call only after checking the viewer's access to the original image. */
export async function readCoverThumbnail(fileName: string): Promise<CoverFile | null> {
  try {
    const cached = await findThumbnail(fileName);
    if (cached) {
      if (!ALLOWED.has(cached.MimeType)) return null;
      if (cached.Data && cached.Data.byteLength > 0) {
        return { data: cached.Data, mimeType: "image/webp" };
      }
      return await readOriginal(fileName);
    }
    return await getOrCreate(fileName);
  } catch (error) {
    console.error("[mokuroku] could not read cover thumbnail", error);
    return readOriginal(fileName);
  }
}
