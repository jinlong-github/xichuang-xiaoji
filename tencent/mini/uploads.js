import { boundedBody, json, reject, statement } from "../../server/http.js";
import { requirePermissions } from "../../server/grants.js";
import { noteIdentifier } from "../../server/note-input.js";
import { uploadedPhoto, savePhotos } from "../../server/photos.js";
import { safeJournalPath } from "../../demo/journal-input.js";
import { discardUploads, enqueuePhotos, drainPhotos } from "../../server/photo-cleanup.js";
import { throttle } from "../../server/attempts.js";

export async function sweepUploads(env) {
  const rows = (await statement(env.DB,
    "SELECT * FROM mini_uploads WHERE expires_at<=? ORDER BY expires_at LIMIT 8",
  Date.now()).all()).results;
  for (const row of rows) {
    const guard = "EXISTS (SELECT 1 FROM mini_uploads WHERE id=? AND expires_at<=?) " +
      "AND NOT EXISTS (SELECT 1 FROM access_photos WHERE object_key=?)";
    const values = [row.id, Date.now(), row.object_key];
    await env.DB.batch([
      ...enqueuePhotos(env.DB, [row.object_key], guard, values),
      statement(env.DB, "DELETE FROM mini_uploads WHERE id=? AND expires_at<=?",
        row.id, Date.now())
    ]);
  }
  await drainPhotos(env);
}

async function uploadForm(request) {
  const type = request.headers.get("Content-Type") || "";
  if (!type.startsWith("multipart/form-data;")) reject(415, "请使用照片上传表单。");
  const bytes = await boundedBody(request, 9 * 1024 * 1024);
  try { return await new Response(bytes, { headers: { "Content-Type": type } }).formData(); }
  catch { reject(400, "照片表单无效。"); }
}

async function authorizeNote(env, access, noteId) {
  const old = await statement(env.DB,
    "SELECT published FROM access_notes WHERE id=?", noteId).first();
  const required = ["photosManage", old ? "notesEdit" : "notesCreate"];
  if (old?.published) required.push("notesPublish");
  requirePermissions(access, required);
}

export async function uploadPhoto(request, env, access) {
  requirePermissions(access, ["photosManage"]);
  await throttle(env.DB, "wx-upload:" + access.user.id, 40);
  await sweepUploads(env);
  const form = await uploadForm(request);
  const noteId = noteIdentifier(form.get("noteId"));
  const path = form.get("path");
  if (!safeJournalPath(path)) reject(400, "照片路径无效。");
  await authorizeNote(env, access, noteId);
  let file = form.get("file");
  // wx.uploadFile may send a generic MIME; trust the existing byte sniffer, not the client.
  if (file && file.type === "application/octet-stream") file = file.slice(0, file.size, "");
  const row = await uploadedPhoto(file, path, noteId);
  const expiresAt = Date.now() + 24 * 3600 * 1000;
  const saved = await savePhotos(env, [row]);
  try {
    const result = await env.DB.batch([statement(env.DB,
      "INSERT INTO mini_uploads SELECT ?,?,?,?,?,?,?,? WHERE " +
      "(SELECT COUNT(*) FROM mini_uploads WHERE owner=?)<24",
    row.id, access.user.id, noteId, row.object_key, path, row.mime, row.size, expiresAt,
    access.user.id)]);
    if (!result[0].meta.changes) reject(409, "暂存照片已达上限，请保存草稿或删除未使用的配图。");
  } catch (error) {
    if (!error.commitUncertain) await discardUploads(env, saved);
    throw error;
  }
  return json({ upload: { id: row.id, path, size: row.size, expiresAt } }, 201);
}

export async function removeUpload(env, access, id) {
  const row = await statement(env.DB, "SELECT * FROM mini_uploads WHERE id=? AND owner=?",
    id, access.user.id).first();
  if (!row) return json({ ok: true });
  const guard = "EXISTS (SELECT 1 FROM mini_uploads WHERE id=? AND owner=?)";
  await env.DB.batch([
    ...enqueuePhotos(env.DB, [row.object_key], guard, [id, access.user.id]),
    statement(env.DB, "DELETE FROM mini_uploads WHERE id=? AND owner=?", id, access.user.id)
  ]);
  await drainPhotos(env);
  return json({ ok: true });
}
