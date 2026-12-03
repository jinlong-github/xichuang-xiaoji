import { reject, revision, statement } from "./http.js";
import { memberSlots, session } from "./identity.js";
import { permissionGuard, requirePermissions } from "./grants.js";
import { enabledUser, enabledSlot, subjectHash } from "./room-records.js";
import { createRecord, updateRecord } from "./room-records.js";

export async function sharedRecord(env, access, key) {
  const sql = "SELECT s.value_json,s.revision FROM (SELECT 1 AS seed) base " +
    "LEFT JOIN access_settings s ON s.key=? WHERE " + enabledUser;
  const row = await statement(env.DB, sql, key, access.user.id).first();
  if (!row) reject(403, "当前账户不能访问此双人空间内容。");
  return { value: row.value_json ? JSON.parse(row.value_json) : null,
    revision: row.revision ?? null };
}

export function expectRevision(input, record) {
  if (!Object.hasOwn(input, "revision")) reject(400, "缺少有效版本，请刷新后重试。");
  if (revision(input.revision, true) !== record.revision) reject(409, "记录已变化，请同步后重试。");
}

export async function saveShared(request, env, access, entry, pair = null) {
  const keys = [entry.permission || "notesEdit"];
  requirePermissions(access, keys);
  const guard = { sql: permissionGuard(keys), values: [access.user.id] };
  if (pair) {
    for (let i = 0; i < memberSlots.length; i++) {
      guard.sql += " AND " + enabledSlot;
      guard.values.push(pair.subjects[i], memberSlots[i]);
    }
  }
  const data = { ...entry, prefix: entry.key, action: entry.key + ".update" };
  const saved = entry.expected ? await updateRecord(env, data, access, guard) :
    await createRecord(env, data, access, guard, 1);
  if (!saved) {
    requirePermissions(await session(request, env), keys);
    reject(409, "记录已变化，请同步后重试。");
  }
  return { value: entry.value, revision: saved.revision };
}

// Use actual subjects rather than the replaceable names of the two member slots.
export async function currentPair(env, access) {
  const seat = memberSlots.indexOf(access.user.slot);
  if (seat < 0) reject(403, "此功能仅供两位情侣成员使用。");
  const sql = "SELECT slot,subject FROM access_users WHERE enabled=1 " +
    "AND slot IN ('longlong','jingjing') AND " + enabledUser;
  const { results } = await statement(env.DB, sql, access.user.id).all();
  const subjects = memberSlots.map(slot => results.find(row => row.slot === slot)?.subject);
  if (subjects[seat] !== access.user.id) reject(403, "当前账户已变化。");
  if (subjects.some(subject => !subject)) return { seat, ready: false };
  return { seat, ready: true, subjects, ids: await Promise.all(subjects.map(subjectHash)) };
}

export function samePair(value, pair) {
  return Boolean(pair.ready && value?.pair?.length === 2 &&
    pair.ids.every((id, i) => value.pair[i] === id));
}
