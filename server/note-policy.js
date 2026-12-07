import { statement } from "./http.js";

export async function notePermissions(env, data) {
  const before = await statement(env.DB,
    "SELECT published FROM access_notes WHERE id=?", data.id).first();
  const keys = [data.expected ? "notesEdit" : "notesCreate"];
  const oldIds = new Set(data.previous.map(photo => photo.id));
  const changedPhotos = data.rows.length !== oldIds.size || data.rows.some(photo =>
    photo.bytes || !oldIds.has(photo.id));
  if (changedPhotos) keys.push("photosManage");
  if (before?.published || data.published) keys.push("notesPublish");
  return keys;
}

export async function removalPolicy(env, id) {
  const note = await statement(env.DB,
    "SELECT published FROM access_notes WHERE id=?", id).first();
  const photos = await statement(env.DB,
    "SELECT object_key,thumb_size FROM access_photos WHERE note_id=?", id).all();
  const keys = ["notesDelete"];
  if (photos.results.length) keys.push("photosManage");
  if (note?.published) keys.push("notesPublish");
  return { keys, photos: photos.results };
}
