import { bodyJson, json, reject, revision, statement } from "./http.js";
import { memberSlots, requireIdentity, session } from "./identity.js";
import { permissionGuard, requirePermissions } from "./grants.js";
import { wishPrefix, letterPrefix, roomLimit, enabledUser, enabledMember } from "./room-records.js";
import { enabledSlot, subjectHash, recordValue } from "./room-records.js";
import { createRecord, updateRecord, removeRecord } from "./room-records.js";
import { routeDecor } from "./room-decor.js";
import { routePet, routeRitual, routeSignal } from "./room-companion.js";
import { routeOnline } from "./room-online.js";
import { routePlans, routeMood } from "./room-life.js";
import { routeDates } from "./room-dates.js";
import { routeAnswers, routeAnswerHistory } from "./room-answers.js";

const idPattern = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const wishPath = new RegExp("^/api/room/wishes/(" + idPattern + ")$");
const letterPath = new RegExp("^/api/room/letters/(" + idPattern + ")$");

function requireRoom(access, letters = false) {
  requireIdentity(access);
  if (!access.canReadPrivate || (letters && !memberSlots.includes(access.user.slot))) {
    reject(403, "当前账户不能访问此双人空间内容。");
  }
}

function textValue(value, maximum, required = true) {
  if (typeof value !== "string" || value.length > maximum || (required && !value.trim())) {
    reject(400, "请填写有效内容，且不要超过字数限制。");
  }
  return value.trim();
}

function writeGuard(access, permission, extra = "", values = []) {
  return { sql: permissionGuard([permission]) + extra, values: [access.user.id, ...values] };
}

async function conflict(request, env, permission, letters = false) {
  const access = await session(request, env);
  requireRoom(access, letters);
  requirePermissions(access, [permission]);
  reject(409, "内容已变化或达到数量上限，请刷新后重试。");
}

async function listWishes(env, access) {
  const sql = "SELECT key,value_json,revision,updated_at FROM access_settings " +
    "WHERE key LIKE ? AND " + enabledUser + " ORDER BY updated_at DESC,key";
  const rows = await statement(env.DB, sql, wishPrefix + "%", access.user.id).all();
  return json({ wishes: rows.results.map(recordValue) });
}

async function newWish(request, env, access) {
  requirePermissions(access, ["notesCreate"]);
  const input = await bodyJson(request, 8192);
  const value = { title: textValue(input.title, 120), detail: textValue(input.detail ?? "", 600,
    false), done: false, createdAt: Date.now(), createdBy: access.user.slot, completedAt: null };
  const entry = { key: wishPrefix + crypto.randomUUID(), value, action: "room.wish.create",
    prefix: wishPrefix };
  const result = await createRecord(env, entry, access, writeGuard(access, "notesCreate"),
    roomLimit.wishes);
  if (!result) return conflict(request, env, "notesCreate");
  return json({ wish: result }, 201);
}

function changedWish(value, input) {
  if (Object.hasOwn(input, "title")) value.title = textValue(input.title, 120);
  if (Object.hasOwn(input, "detail")) value.detail = textValue(input.detail, 600, false);
  if (Object.hasOwn(input, "done")) {
    if (typeof input.done !== "boolean") reject(400, "请选择有效的完成状态。");
    if (value.done !== input.done) value.completedAt = input.done ? Date.now() : null;
    value.done = input.done;
  }
  if (!["title", "detail", "done"].some(key => Object.hasOwn(input, key))) {
    reject(400, "没有可修改的愿望内容。");
  }
  return value;
}

async function editWish(request, env, access, id) {
  requirePermissions(access, ["notesEdit"]);
  const input = await bodyJson(request, 8192);
  const expected = revision(input.revision);
  const key = wishPrefix + id;
  const old = await statement(env.DB, "SELECT value_json,revision FROM access_settings WHERE key=?",
    key).first();
  if (!old || old.revision !== expected) return conflict(request, env, "notesEdit");
  const value = changedWish(JSON.parse(old.value_json), input);
  const entry = { key, value, expected, action: "room.wish.update" };
  const result = await updateRecord(env, entry, access, writeGuard(access, "notesEdit"));
  if (!result) return conflict(request, env, "notesEdit");
  return json({ wish: result });
}

async function deleteWish(request, env, access, id) {
  requirePermissions(access, ["notesDelete"]);
  const input = await bodyJson(request);
  const entry = { key: wishPrefix + id, expected: revision(input.revision),
    action: "room.wish.delete" };
  if (!await removeRecord(env, entry, access, writeGuard(access, "notesDelete"))) {
    return conflict(request, env, "notesDelete");
  }
  return json({ deleted: id });
}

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
    from, to, createdAt: Date.now() };
  const recipient = await statement(env.DB,
    "SELECT subject FROM access_users WHERE slot=? AND enabled=1", to).first();
  if (!recipient) reject(409, "对方尚未绑定或已停用账号。");
  const key = letterPrefix + await subjectHash(recipient.subject) + "." + crypto.randomUUID();
  const entry = { key, value, action: "room.letter.send", prefix: letterPrefix };
  const guard = writeGuard(access, "notesCreate", " AND " + enabledSlot + " AND " + enabledSlot,
    [access.user.id, from, recipient.subject, to]);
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

export async function routeRoom(request, env, access, path) {
  const letters = path === "/api/room/letters" || letterPath.test(path);
  requireRoom(access, letters);
  const method = request.method;
  if (path === "/api/room/dates") return routeDates(request, env, access);
  if (path === "/api/room/plans") return routePlans(request, env, access);
  if (path === "/api/room/mood") return routeMood(request, env, access);
  if (path === "/api/room/answers") return routeAnswers(request, env, access);
  if (path === "/api/room/answers/history") return routeAnswerHistory(request, env, access);
  if (path === "/api/room/decor") return routeDecor(request, env, access);
  if (path === "/api/room/pet") return routePet(request, env, access);
  if (path === "/api/room/ritual") return routeRitual(request, env, access);
  if (path === "/api/room/signal") return routeSignal(request, env, access);
  const match = /^\/api\/room\/game\/(gomoku|junqi)$/.exec(path);
  if (match) return routeOnline(request, env, access, match[1]);
  if (path === "/api/room/wishes" && method === "GET") return listWishes(env, access);
  if (path === "/api/room/wishes" && method === "POST") return newWish(request, env, access);
  const wish = wishPath.exec(path);
  if (wish && method === "PATCH") return editWish(request, env, access, wish[1]);
  if (wish && method === "DELETE") return deleteWish(request, env, access, wish[1]);
  if (path === "/api/room/letters" && method === "GET") return listLetters(env, access);
  if (path === "/api/room/letters" && method === "POST") return sendLetter(request, env, access);
  const letter = letterPath.exec(path);
  if (letter && method === "DELETE") return deleteLetter(request, env, access, letter[1]);
  return json({ error: "接口不存在或不支持此操作。" }, 404);
}
