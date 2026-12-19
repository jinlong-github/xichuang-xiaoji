import { enqueuePhotos, discardUploads, drainPhotos } from "./photo-cleanup.js";
import { parseNote } from "../demo/markdown.js";
import { orderedAssets } from "../demo/gallery-model.js";
import { notePageSize, noteCursor, parseNoteCursor } from "../demo/note-page.js";
import { bodyJson, json, reject, revision, statement, validateDomain } from "./http.js";
import { requireWrite, session } from "./identity.js";
import { noteIdentifier, noteInput } from "./note-input.js";
import { publicPhoto, savePhotos, photoKeys } from "./photos.js";
import { permissionGuard, requirePermissions } from "./grants.js";
import { notePermissions, removalPolicy } from "./note-policy.js";

const writer = "EXISTS (SELECT 1 FROM access_users WHERE subject=? AND enabled=1)";

function outputNote(row, photos, compact) {
  const parsed = compact ? { source: row.source } : parseNote(row.path, row.source);
  const note = { ...parsed, id: row.id, path: row.path,
    fields: JSON.parse(row.fields_json), revision: row.revision, published: Boolean(row.published),
    assets: photos };
  if (!compact) note.assets = orderedAssets(note);
  return note;
}

async function visibleNotes(env, subject, cursor, search, pageSize) {
  const after = cursor ? " AND (created_at<? OR (created_at=? AND id>?))" : "";
  const values = cursor ? [cursor.created_at, cursor.created_at, cursor.id] : [];
  const match = search ? " AND lower(source) LIKE ?" : "";
  const term = search ? ["%" + search.toLowerCase()
    .replaceAll("!", "!!").replaceAll("%", "!%").replaceAll("_", "!_") + "%"] : [];
  const condition = match ? match + " ESCAPE '!'" : "";
  const sql = "SELECT * FROM access_notes WHERE (published=1 OR " + writer + ")" +
    condition + after +
    " ORDER BY created_at DESC,id LIMIT ?";
  const result = await statement(env.DB, sql, subject, ...term, ...values, pageSize + 1).all();
  return result.results;
}

async function visiblePhotoGroups(env, subject, rows) {
  const placeholders = rows.map(() => "?").join(",");
  const sql = "SELECT p.* FROM access_photos p JOIN access_notes n ON p.note_id=n.id " +
    "WHERE p.note_id IN (" + placeholders + ") AND (n.published=1 OR " + writer + ")";
  const photos = await statement(env.DB, sql, ...rows.map(row => row.id), subject).all();
  const grouped = new Map();
  for (const photo of photos.results) {
    if (!grouped.has(photo.note_id)) grouped.set(photo.note_id, []);
    grouped.get(photo.note_id).push(publicPhoto(photo));
  }
  return grouped;
}

function noteCard(note) {
  const { id, title, date, time = "", place, tags, published, assets } = note;
  const excerpt = (note.fields?.mine || note.body || "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/^#+\s*/gm, "").trim().slice(0, 90);
  return { id, title, date, time, place, tags, published, assets, excerpt };
}

export async function listNotes(request, env, access, cards = false) {
  const query = new URL(request.url).searchParams;
  const cursor = validateDomain(() => parseNoteCursor(query.get("cursor")));
  const subject = access.user?.id || "";
  const search = (query.get("q") || "").trim();
  if (search.length > 120) reject(400, "搜索词最多 120 字。");
  const pageSize = cards ? 12 : notePageSize;
  const rows = await visibleNotes(env, subject, cursor, search, pageSize);
  const page = rows.slice(0, pageSize);
  const nextCursor = rows.length > pageSize ? noteCursor(page.at(-1)) : null;
  if (!page.length) return json({ notes: [], nextCursor });
  const grouped = await visiblePhotoGroups(env, subject, page);
  const compact = !cards && request.headers.get("X-Journal-Format") === "compact";
  const notes = page.map(row => outputNote(row, grouped.get(row.id) || [], compact));
  return json({ notes: cards ? notes.map(noteCard) : notes, nextCursor });
}

function noteWrite(env, data, access) {
  const now = Date.now();
  const guard = data.claimGuard || { sql: "1=1", values: [] };
  const permitted = permissionGuard(data.required) + " AND (" + guard.sql + ")";
  const values = [data.path, data.note.source, JSON.stringify(data.fields), data.revision,
    Number(data.published), access.user.id, now];
  if (data.expected) {
    const sql = "UPDATE access_notes SET path=?,source=?,fields_json=?,revision=?,published=?," +
      "updated_by=?,updated_at=? WHERE id=? AND revision=? AND " + permitted;
    return statement(env.DB, sql, ...values, data.id, data.expected,
      access.user.id, ...guard.values);
  }
  const sql = "INSERT INTO access_notes " +
    "(path,source,fields_json,revision,published,updated_by,updated_at,id,created_by,created_at) " +
    "SELECT ?,?,?,?,?,?,?,?,?,? WHERE " + permitted +
    " ON CONFLICT DO NOTHING";
  return statement(env.DB, sql, ...values, data.id, access.user.id, now,
    access.user.id, ...guard.values);
}

function photoWrites(env, data) {
  const current = "EXISTS (SELECT 1 FROM access_notes WHERE id=? AND revision=?)";
  const remove = "DELETE FROM access_photos WHERE note_id=? AND " + current;
  const entries = [statement(env.DB, remove, data.id, data.id, data.revision)];
  const insert = "INSERT INTO access_photos (id,note_id,object_key,path,mime,size,thumb_size) " +
    "SELECT ?,?,?,?,?,?,? WHERE " + current;
  for (const row of data.rows) {
    entries.push(statement(env.DB, insert, row.id, data.id, row.object_key,
      row.path, row.mime, row.size, row.thumb_size ?? null, data.id, data.revision));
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
  const kept = new Set(data.rows.map(row => row.id));
  const retired = data.previous.filter(row => !kept.has(row.id));
  const guard = "EXISTS (SELECT 1 FROM access_notes WHERE id=? AND revision=?)";
  const jobs = enqueuePhotos(env.DB, retired.flatMap(photoKeys), guard, [data.id, data.revision]);
  const saved = await savePhotos(env, data.rows);
  let result;
  try {
    result = await env.DB.batch([noteWrite(env, data, access),
      ...jobs, ...photoWrites(env, data), noteAudit(env, data, access),
      ...(data.extraWrites || [])]);
  } catch (error) {
    // A lost COMMIT acknowledgement can leave the new rows durably committed.
    if (!error.commitUncertain) await discardUploads(env, saved);
    throw error;
  }
  if (!result[0].meta.changes) {
    await discardUploads(env, saved);
    return false;
  }
  await drainPhotos(env);
  return true;
}

export async function putNote(request, env, access, identifier) {
  requireWrite(access);
  const id = noteIdentifier(identifier);
  const data = await noteInput(request, env, id);
  return putValidatedNote(request, env, access, data);
}

export async function putValidatedNote(request, env, access, data) {
  requireWrite(access);
  const id = data.id;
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
  const guard = "EXISTS (SELECT 1 FROM access_notes WHERE id=? AND revision=? AND " +
    permissionGuard(policy.keys) + ")";
  const jobs = enqueuePhotos(env.DB, policy.photos.flatMap(photoKeys), guard,
    [id, expected, access.user.id]);
  const result = await env.DB.batch([
    ...jobs, removalAudit(env, id, expected, access.user.id, policy.keys),
    statement(env.DB, sql, id, expected, access.user.id)
  ]);
  if (!result.at(-1).meta.changes) {
    requirePermissions(await session(request, env), policy.keys);
    reject(409, "小记已更新或已删除，请刷新后重试。");
  }
  await drainPhotos(env);
  return json({ deleted: id });
}

export async function getNote(env, access, identifier) {
  const id = noteIdentifier(identifier);
  const subject = access.user?.id || "";
  const row = await statement(env.DB, "SELECT * FROM access_notes WHERE id=? AND " +
    "(published=1 OR " + writer + ")", id, subject).first();
  if (!row) reject(404, "小记不存在或无权查看。");
  const groups = await visiblePhotoGroups(env, subject, [row]);
  return json({ note: outputNote(row, groups.get(id) || [], false) });
}
