import { thumbnailSide, thumbnailLimit, validThumbnail } from "./photo-variant.js";

export async function makeThumbnail(blob) {
  if (blob.size <= 32000 || blob.size > 8 * 1024 * 1024 || blob.type === "image/gif" ||
    typeof globalThis.createImageBitmap !== "function" || !globalThis.document) return null;
  let bitmap, canvas;
  try {
    bitmap = await createImageBitmap(blob);
    if (bitmap.width * bitmap.height > 40000000) return null;
    const scale = Math.min(1, thumbnailSide / Math.max(bitmap.width, bitmap.height));
    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const result = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", .8));
    if (!result || result.type !== "image/webp" || result.size >= blob.size ||
      result.size > thumbnailLimit) return null;
    return validThumbnail(new Uint8Array(await result.arrayBuffer())) ? result : null;
  } catch { return null; }
  finally {
    bitmap?.close();
    if (canvas) canvas.width = canvas.height = 1;
  }
}
