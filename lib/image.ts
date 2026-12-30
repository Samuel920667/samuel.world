export const PHOTO_MAX_BYTES = 1_000_000;
export const PHOTO_MAX_DIMENSION = 1600;

type Encode = (scale: number, quality: number) => Promise<Blob>;

/**
 * Re-encode until the result fits in `maxBytes`: lower JPEG quality first,
 * then shrink the image. Throws if it can't get small enough.
 */
export async function compressToLimit(encode: Encode, maxBytes = PHOTO_MAX_BYTES): Promise<Blob> {
  const qualities = [0.85, 0.75, 0.65, 0.55];
  let scale = 1;
  for (let round = 0; round < 4; round++) {
    for (const q of qualities) {
      const blob = await encode(scale, q);
      if (blob.size <= maxBytes) return blob;
    }
    scale *= 0.75;
  }
  throw new Error("That picture is too large. Please choose a smaller one.");
}

/** Resize and compress a photo in the browser to a JPEG of about 1 MB or less. */
export async function compressImage(file: File, maxBytes = PHOTO_MAX_BYTES): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");

  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    source = await loadImage(file);
  }
  const w0 = "naturalWidth" in source ? source.naturalWidth : source.width;
  const h0 = "naturalHeight" in source ? source.naturalHeight : source.height;
  const base = Math.min(1, PHOTO_MAX_DIMENSION / Math.max(w0, h0));

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("We couldn't read that picture.");

  const encode: Encode = (scale, quality) => {
    canvas.width = Math.max(1, Math.round(w0 * base * scale));
    canvas.height = Math.max(1, Math.round(h0 * base * scale));
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height); // transparent PNGs -> black, not garbage
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("We couldn't read that picture."))), "image/jpeg", quality)
    );
  };

  try {
    return await compressToLimit(encode, maxBytes);
  } finally {
    if ("close" in source) source.close();
  }
}

export const THUMB_SIZE = 128; // avatars show at 40 px, so 128 px stays sharp on 3x screens

/** Square, centre-cropped JPEG for avatars on the Earth (~10 KB instead of ~1 MB). */
export async function createThumbnail(image: Blob, size = THUMB_SIZE): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("We couldn't read that picture.");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("We couldn't read that picture."))), "image/jpeg", 0.8)
    );
  } finally {
    bitmap.close();
  }
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("We couldn't read that picture. Try a JPG or PNG."));
    };
    img.src = url;
  });
}
