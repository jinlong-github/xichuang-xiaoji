import { discardUploads } from "./photo-cleanup.js";
import { json, reject, statement } from "./http.js";
import { thumbnailLimit, validThumbnail } from "../demo/photo-variant.js";

const limit = 8 * 1024 * 1024;
const extension = { "image/jpeg": /\.jpe?g$/i, "image/png": /\.png$/i,
  "image/gif": /\.gif$/i, "image/webp": /\.webp$/i, "image/avif": /\.avif$/i };

function ascii(bytes, start, length) {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

function imageType(bytes) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte)) {
    return "image/png";
  }
  if (["GIF87a", "GIF89a"].includes(ascii(bytes, 0, 6))) return "image/gif";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "image/webp";
  if (bytes.length >= 24 && ascii(bytes, 4, 4) === "ftyp") {
    const brands = ascii(bytes, 8, Math.min(56, bytes.length - 8));
    if (/avif|avis/.test(brands)) return "image/avif";
  }
  reject(415, "照片内容不是支持的图片格式。");
}

export async function uploadedPhoto(file, path, noteId) {
  if (!file || typeof file.arrayBuffer !== "function") reject(400, "缺少照片文件。");
  if (!file.size || file.size > limit) reject(413, "每张照片须大于 0 且不超过 8 MiB。");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = imageType(bytes);
  if (!extension[mime].test(path) || (file.type && file.type !== mime)) {
    reject(415, "照片扩展名、类型与内容不一致。");
  }
  const id = crypto.randomUUID();
  return { id, note_id: noteId, object_key: "notes/" + noteId + "/" + id,
    path, mime, size: bytes.byteLength, bytes };
}

function thumbKey(row) { return row.object_key + ".thumb.webp"; }

export async function attachThumbnail(row, file) {
  if (!file || typeof file.arrayBuffer !== "function" || file.type !== "image/webp" ||
    !file.size || file.size >= row.size || file.size > thumbnailLimit) {
    reject(400, "缩略图格式或容量无效。");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!validThumbnail(bytes)) reject(415, "缩略图须为不超过 640px 的静态 WebP。");
  row.thumb_size = bytes.length;
  row.thumbBytes = bytes;
}

export function photoKeys(row) {
  return row.thumb_size ? [row.object_key, thumbKey(row)] : [row.object_key];
}

export function publicPhoto(row) {
  const url = "/api/photos/" + row.id;
  return { id: row.id, path: row.path, url, mime: row.mime, size: row.size,
    ...(row.thumb_size ? { thumbnail: url + "?variant=thumb", thumbnailSize: row.thumb_size } : {})
  };
}

export async function savePhotos(env, rows) {
  const saved = [];
  try {
    for (const row of rows.filter(item => item.bytes)) {
      await env.BUCKET.put(row.object_key, row.bytes, { httpMetadata: { contentType: row.mime } });
      saved.push(row.object_key);
      if (row.thumbBytes) {
        const key = thumbKey(row);
        await env.BUCKET.put(key, row.thumbBytes, { httpMetadata: { contentType: "image/webp" } });
        saved.push(key);
      }
    }
  } catch (error) {
    await discardUploads(env, saved);
    throw error;
  }
  return saved;
}

export async function readPhoto(request, env, access, id) {
  const sql = "SELECT p.* FROM access_photos p JOIN access_notes n ON p.note_id=n.id " +
    "WHERE p.id=? AND (n.published=1 OR EXISTS " +
    "(SELECT 1 FROM access_users WHERE subject=? AND enabled=1))";
  const row = await statement(env.DB, sql, id, access.user?.id || "").first();
  if (!row) return json({ error: "照片不存在或不可浏览。" }, 404);
  const variant = new URL(request.url).searchParams.get("variant");
  if (variant !== null && variant !== "thumb") reject(400, "照片类型无效。");
  const thumb = variant === "thumb";
  if (thumb && !row.thumb_size) return json({ error: "没有缩略图。" }, 404);
  const object = await env.BUCKET.get(thumb ? thumbKey(row) : row.object_key);
  if (!object) return json({ error: "照片暂不可用。" }, 404);
  return new Response(request.method === "HEAD" ? null : object.body, { headers: {
    "Content-Type": thumb ? "image/webp" : row.mime,
    "Content-Length": String(thumb ? row.thumb_size : row.size),
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin", "Vary": "Cookie"
  } });
}
