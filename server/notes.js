import { parseNote } from "../demo/markdown.js";
import { bodyJson, json, reject, revision, statement } from "./http.js";
import { requireWrite, session } from "./identity.js";
import { noteIdentifier, noteInput } from "./note-input.js";
import { publicPhoto, savePhotos } from "./photos.js";
import { permissionGuard, requirePermissions } from "./grants.js";
import { notePermissions, removalPolicy } from "./note-policy.js";

const writer = "EXISTS (SELECT 1 FROM access_users WHERE subject=? AND enabled=1)";

function outputNote(row, photos) {
  return { ...parseNote(row.path, row.source), id: row.id, path: row.path,
    fields: JSON.parse(row.fields_json), revision: row.revision, published: Boolean(row.published),
    assets: photos };
}

export async function listNotes(env, access) {
  const sql = "SELECT * FROM access_notes WHERE published=1 OR " + writer +
    " ORDER BY created_at DESC,id";
  const notes = await statement(env.DB, sql, access.user?.id || "").all();
  if (!notes.results.length) return json({ notes: [] });
  const visiblePhotos = "SELECT p.* FROM access_photos p JOIN access_notes n ON p.note_id=n.id " +
    "WHERE n.published=1 OR " + writer;
  const photos = await statement(env.DB, visiblePhotos, access.user?.id || "").all();
  const grouped = new Map();
  for (const photo of photos.results) {
    if (!grouped.has(photo.note_id)) grouped.set(photo.note_id, []);
    grouped.get(photo.note_id).push(publicPhoto(photo));
  }
  return json({ notes: notes.results.map(row => outputNote(row, grouped.get(row.id) || [])) });
}

function noteWrite(env, data, access) {
  const now = Date.now();
  const values = [data.path, data.note.source, JSON.stringify(data.fields), data.revision,
    Number(data.published), access.user.id, now];
  if (data.expected) {
    const sql = "UPDATE access_notes SET path=?,source=?,fields_json=?,revision=?,published=?," +
      "updated_by=?,updated_at=? WHERE id=? AND revision=? AND " + permissionGuard(data.required);
    return statement(env.DB, sql, ...values, data.id, data.expected, access.user.id);
  }
  const sql = "INSERT INTO access_notes " +
    "(path,source,fields_json,revision,published,updated_by,updated_at,id,created_by,created_at) " +
    "SELECT ?,?,?,?,?,?,?,?,?,? WHERE " + permissionGuard(data.required) +
    " ON CONFLICT DO NOTHING";
  return statement(env.DB, sql, ...values, data.id, access.user.id, now, access.user.id);
}

function photoWrites(env, data) {
  const current = "EXISTS (SELECT 1 FROM access_notes WHERE id=? AND revision=?)";
  const remove = "DELETE FROM access_photos WHERE note_id=? AND " + current;
  const entries = [statement(env.DB, remove, data.id, data.id, data.revision)];
  const insert = "INSERT INTO access_photos (id,note_id,object_key,path,mime,size) " +
    "SELECT ?,?,?,?,?,? WHERE " + current;
  for (const row of data.rows) {
    entries.push(statement(env.DB, insert, row.id, data.id, row.object_key,
      row.path, row.mime, row.size, data.id, data.revision));
  }
  return entries;
}

function noteAudit(env, data, access) {
  const sql = "INSERT INTO access_audit (id,actor,action,target,created_at) " +
    "SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM access_notes WHERE id=? AND revision=?)";
  return statement(env.DB, sql, crypto.randomUUID(), access.user.id,
    data.expected ? "note.update" : "note.create", data.id, Date.now(), data.id, data.revision);
}

async function persistNote(env, data, access) {
  const saved = await savePhotos(env, data.rows);
  let result;
  try {
    result = await env.DB.batch([noteWrite(env, data, access),
      ...photoWrites(env, data), noteAudit(env, data, access)]);
  } catch (error) {
    // A lost COMMIT acknowledgement can leave the new rows durably committed.
    if (!error.commitUncertain) await Promise.allSettled(saved.map(key => env.BUCKET.delete(key)));
    throw error;
  }
  if (!result[0].meta.changes) {
    await Promise.allSettled(saved.map(key => env.BUCKET.delete(key)));
    return false;
  }
  const kept = new Set(data.rows.map(row => row.id));
  const retired = data.previous.filter(row => !kept.has(row.id));
  await Promise.allSettled(retired.map(row => env.BUCKET.delete(row.object_key)));
  return true;
}

export async function putNote(request, env, access, identifier) {
  requireWrite(access);
  const id = noteIdentifier(identifier);
  const data = await noteInput(request, env, id);
  data.required = await notePermissions(env, data);
  requirePermissions(access, data.required);
  if (!await persistNote(env, data, access)) {
    requirePermissions(await session(request, env), data.required);
    reject(409, "小记已更新或已删除，请刷新后重新编辑。");
  }
  const note = { ...data.note, id, path: data.path, fields: data.fields,
    revision: data.revision, published: data.published, assets: data.rows.map(publicPhoto) };
  return json({ note }, data.expected ? 200 : 201);
}

function removalAudit(env, id, expected, actor, keys) {
  const sql = "INSERT INTO access_audit (id,actor,action,target,created_at) SELECT ?,?,?,?,? " +
    "WHERE EXISTS (SELECT 1 FROM access_notes WHERE id=? AND revision=? AND " +
    permissionGuard(keys) + ")";
  return statement(env.DB, sql, crypto.randomUUID(), actor, "note.delete", id,
    Date.now(), id, expected, actor);
}

export async function deleteNote(request, env, access, identifier) {
  requirePermissions(access, ["notesDelete"]);
  const id = noteIdentifier(identifier);
  const value = await bodyJson(request);
  const expected = revision(value.revision);
  const policy = await removalPolicy(env, id);
  requirePermissions(access, policy.keys);
  const sql = "DELETE FROM access_notes WHERE id=? AND revision=? AND " +
    permissionGuard(policy.keys);
  const result = await env.DB.batch([
    removalAudit(env, id, expected, access.user.id, policy.keys),
    statement(env.DB, sql, id, expected, access.user.id)
  ]);
  if (!result[1].meta.changes) {
    requirePermissions(await session(request, env), policy.keys);
    reject(409, "小记已更新或已删除，请刷新后重试。");
  }
  await Promise.allSettled(policy.photos.map(row => env.BUCKET.delete(row.object_key)));
  return json({ deleted: id });
}
