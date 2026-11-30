/**
 * Photos live in Firebase Storage under the parking's folder:
 *
 *   orgs/{orgId}/customers/{customerId}/{file}.jpg   rider photo
 *   orgs/{orgId}/motorcycles/{plateKey}/{file}.jpg   bike photo
 *   orgs/{orgId}/sessions/{sessionId}/{file}.jpg     condition photos at check-in
 *
 * Firestore documents store only the path. Files are never overwritten or
 * deleted (storage.rules); a new photo gets a new file name.
 */

/** Hard limit enforced by storage.rules (1 MB). */
export const MAX_PHOTO_BYTES = 1024 * 1024;
export const MAX_CONDITION_PHOTOS = 3;

/**
 * How small each kind of photo is made. A face needs far fewer pixels than a
 * plate or a scratch. Photos are squeezed until they're under `targetBytes`.
 */
export const PHOTO_PROFILES = {
  rider: { maxSide: 640, targetBytes: 60_000 },
  bike: { maxSide: 1024, targetBytes: 100_000 },
  condition: { maxSide: 1024, targetBytes: 100_000 },
} as const;
export type PhotoKind = keyof typeof PHOTO_PROFILES;

function fileName(ext: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${Date.now()}-${random}.${ext}`;
}

export const extensionFor = (type: string) => (type === "image/webp" ? "webp" : "jpg");

export const riderPhotoPath = (orgId: string, customerId: string, ext = "jpg") =>
  `orgs/${orgId}/customers/${customerId}/${fileName(ext)}`;

export const bikePhotoPath = (orgId: string, plateKey: string, ext = "jpg") =>
  `orgs/${orgId}/motorcycles/${plateKey}/${fileName(ext)}`;

export const conditionPhotoPath = (orgId: string, sessionId: string, ext = "jpg") =>
  `orgs/${orgId}/sessions/${sessionId}/${fileName(ext)}`;

/** True if `path` is a photo file inside `folder` (used to validate before saving). */
export function isPhotoPathIn(path: string, folder: string): boolean {
  return new RegExp(`^${folder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/[A-Za-z0-9._-]+$`).test(
    path,
  );
}

/** Size that fits inside `max`×`max`, keeping the aspect ratio (never upscales). */
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Quality/size steps tried in order until a photo is under its target size. */
export const COMPRESSION_STEPS: { scale: number; quality: number }[] = [
  { scale: 1, quality: 0.62 },
  { scale: 1, quality: 0.5 },
  { scale: 0.8, quality: 0.5 },
  { scale: 0.65, quality: 0.45 },
  { scale: 0.5, quality: 0.4 },
];

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** WebP is ~30% smaller than JPEG; use it when the browser can encode it. */
async function bestType(canvas: HTMLCanvasElement): Promise<string> {
  const probe = await encode(canvas, "image/webp", 0.5);
  return probe?.type === "image/webp" ? "image/webp" : "image/jpeg";
}

/**
 * Make a camera photo as light as possible for its purpose: resize to the
 * kind's max side, strip metadata (re-encoding drops EXIF/GPS), prefer WebP,
 * then lower quality and size step by step until it's under the target
 * (usually 40–90 KB instead of 3–6 MB). Respects the phone's rotation.
 */
export async function compressPhoto(file: Blob, kind: PhotoKind): Promise<Blob> {
  const { maxSide, targetBytes } = PHOTO_PROFILES[kind];
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const base = fitWithin(bitmap.width, bitmap.height, maxSide);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This device can't process photos.");

  let type = "image/jpeg";
  let smallest: Blob | null = null;
  for (const [i, step] of COMPRESSION_STEPS.entries()) {
    canvas.width = Math.max(1, Math.round(base.width * step.scale));
    canvas.height = Math.max(1, Math.round(base.height * step.scale));
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (i === 0) type = await bestType(canvas);
    const blob = await encode(canvas, type, step.quality);
    if (blob && (!smallest || blob.size < smallest.size)) smallest = blob;
    if (blob && blob.size <= targetBytes) break;
  }
  bitmap.close();

  if (!smallest || smallest.size >= MAX_PHOTO_BYTES) {
    throw new Error("Couldn't make this photo small enough. Try another photo.");
  }
  return smallest;
}
