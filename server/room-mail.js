import { bodyJson, json, reject, revision, statement } from "./http.js";
import { memberSlots } from "./identity.js";
import { requirePermissions } from "./grants.js";
import { letterPrefix, roomLimit, enabledMember, enabledSlot } from "./room-records.js";
import { subjectHash, recordValue, createRecord } from "./room-records.js";
import { updateRecord, removeRecord } from "./room-records.js";
import { textValue, writeGuard, conflict } from "./room-policy.js";

function letterValue(row, subject) {
  return { ...recordValue(row), direction: row.updated_by === subject ? "sent" : "received" };
}

async function listLetters(env, access) {
  const subject = access.user.id;
  const prefix = letterPrefix + await subjectHash(subject) + ".%";
  const sql = "SELECT key,value_json,revision,updated_at,updated_by FROM access_settings " +
    "WHERE (key LIKE ? OR (key LIKE ? AND updated_by=?)) AND " + enabledMember +
    " ORDER BY updated_at DESC,key";
  const rows = await statement(env.DB, sql, prefix, letterPrefix + "%", subject, subject).all();
  return json({ letters: rows.results.map(row => letterValue(row, subject)) });
}

async function sendLetter(request, env, access) {
  requirePermissions(access, ["notesCreate"]);
  const input = await bodyJson(request, 16384);
  const from = access.user.slot;
  const to = memberSlots.find(slot => slot !== from);
  const value = { title: textValue(input.title, 120), message: textValue(input.message, 2000),
    from, to, createdAt: Date.now(), readAt: null };
  const recipient = await statement(env.DB,
    "SELECT subject FROM access_users WHERE slot=? AND enabled=1", to).first();
  if (!recipient) reject(409, "对方尚未绑定或已停用账号。");
  const key = letterPrefix + await subjectHash(recipient.subject) + "." + crypto.randomUUID();
  const entry = { key, value, action: "room.letter.send", prefix: letterPrefix };
  const guard = writeGuard(access, "notesCreate", " AND " + enabledSlot + " AND " + enabledSlot,
    [access.user.id, from, recipient.subject, to]);
  if (input.replyTo !== undefined) {
    const reply = await replyGuard(env, access, input.replyTo, recipient.subject);
    value.replyTo = input.replyTo;
    guard.sql += " AND " + reply.sql;
    guard.values.push(...reply.values);
  }
  const result = await createRecord(env, entry, access, guard, roomLimit.letters);
  if (!result) return conflict(request, env, "notesCreate", true);
  return json({ letter: { ...result, direction: "sent" } }, 201);
}

async function deleteLetter(request, env, access, id) {
  requirePermissions(access, ["notesDelete"]);
  const input = await bodyJson(request);
  const expected = revision(input.revision);
  const sql = "SELECT key FROM access_settings WHERE key LIKE ? AND updated_by=? AND " +
    enabledMember;
  const old = await statement(env.DB, sql, letterPrefix + "%." + id, access.user.id,
    access.user.id).first();
  if (!old) reject(404, "未找到可撤回的情书。");
  const guard = writeGuard(access, "notesDelete", " AND updated_by=? AND " + enabledMember,
    [access.user.id, access.user.id]);
  const entry = { key: old.key, expected, action: "room.letter.withdraw" };
  if (!await removeRecord(env, entry, access, guard)) {
    return conflict(request, env, "notesDelete", true);
  }
  return json({ deleted: id });
}

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

async function receivedKey(subject, id) {
  return letterPrefix + await subjectHash(subject) + "." + id;
}

async function replyGuard(env, access, id, sender) {
  if (typeof id !== "string" || !uuid.test(id)) reject(400, "回信对象无效。");
  const key = await receivedKey(access.user.id, id);
  const sql = "SELECT key FROM access_settings WHERE key=? AND updated_by=?";
  if (!await statement(env.DB, sql, key, sender).first()) {
    reject(409, "原信已撤回或对方账号已变化，请重新确认收件人。");
  }
  return { sql: "EXISTS (SELECT 1 FROM access_settings WHERE key=? AND updated_by=?)",
    values: [key, sender] };
}

async function markRead(request, env, access, id) {
  requirePermissions(access, ["notesEdit"]);
  const input = await bodyJson(request, 4096);
  const expected = revision(input.revision);
  if (input.action !== "read") reject(400, "请选择有效的信箱操作。");
  const key = await receivedKey(access.user.id, id);
  const sql = "SELECT key,value_json,revision,updated_at,updated_by FROM access_settings " +
    "WHERE key=? AND updated_by<>? AND " + enabledMember;
  const old = await statement(env.DB, sql, key, access.user.id, access.user.id).first();
  if (!old) reject(404, "未找到可确认已读的情书。");
  const value = JSON.parse(old.value_json);
  if (value.readAt) return json({ letter: letterValue(old, access.user.id) });
  if (old.revision !== expected) return conflict(request, env, "notesEdit", true);
  value.readAt = Date.now();
  const guard = writeGuard(access, "notesEdit", " AND updated_by<>? AND " + enabledSlot,
    [access.user.id, access.user.id, access.user.slot]);
  const entry = { key, value, expected, action: "room.letter.read",
    preserveOwner: true, updatedAt: old.updated_at };
  const result = await updateRecord(env, entry, access, guard);
  if (!result) return conflict(request, env, "notesEdit", true);
  return json({ letter: { ...result, direction: "received" } });
}

export function routeLetters(request, env, access, id) {
  const method = request.method;
  if (!id && method === "GET") return listLetters(env, access);
  if (!id && method === "POST") return sendLetter(request, env, access);
  if (id && method === "PATCH") return markRead(request, env, access, id);
  if (id && method === "DELETE") return deleteLetter(request, env, access, id);
  return json({ error: "接口不存在或不支持此操作。" }, 404);
}
