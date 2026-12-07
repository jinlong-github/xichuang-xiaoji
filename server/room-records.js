import { statement } from "./http.js";

export const wishPrefix = "room.wish.";
export const letterPrefix = "room.letter.";
export const roomLimit = Object.freeze({ wishes: 200, letters: 500 });
export const enabledUser = "EXISTS (SELECT 1 FROM access_users WHERE subject=? AND enabled=1)";
export const enabledMember = "EXISTS (SELECT 1 FROM access_users WHERE subject=? AND enabled=1 " +
  "AND slot IN ('longlong','jingjing'))";
export const enabledSlot = "EXISTS (SELECT 1 FROM access_users WHERE subject=? AND slot=? " +
  "AND enabled=1)";

export async function subjectHash(subject) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(subject));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function recordValue(row) {
  return { ...JSON.parse(row.value_json), id: row.key.split(".").at(-1),
    revision: row.revision, updatedAt: row.updated_at };
}

function recordAudit(db, key, next, actor, action, guard = "1=1", values = []) {
  const sql = "INSERT INTO access_audit (id,actor,action,target,created_at) SELECT ?,?,?,?,? " +
    "WHERE EXISTS (SELECT 1 FROM access_settings WHERE key=? AND revision=? AND " + guard + ")";
  return statement(db, sql, crypto.randomUUID(), actor, action, key, Date.now(), key, next,
    ...values);
}

export async function createRecord(env, entry, access, guard, limit) {
  const { key, value, action, prefix } = entry;
  const actor = access.user.id;
  const next = crypto.randomUUID();
  const now = Date.now();
  const sql = "INSERT INTO access_settings (key,value_json,revision,updated_by,updated_at) " +
    "SELECT ?,?,?,?,? WHERE " + guard.sql +
    " AND (SELECT COUNT(*) FROM access_settings WHERE key LIKE ?) < ? ON CONFLICT DO NOTHING";
  const result = await env.DB.batch([
    statement(env.DB, sql, key, JSON.stringify(value), next, actor, now, ...guard.values,
      prefix + "%", limit),
    recordAudit(env.DB, key, next, actor, action)
  ]);
  if (!result[0].meta.changes) return null;
  return recordValue({ key, value_json: JSON.stringify(value), revision: next, updated_at: now });
}

export async function updateRecord(env, entry, access, guard) {
  const { key, value, expected, action } = entry;
  const actor = access.user.id;
  const next = crypto.randomUUID();
  const now = Date.now();
  const metadata = entry.preserveOwner ? "" : ",updated_by=?,updated_at=?";
  const values = entry.preserveOwner ? [] : [actor, now];
  const sql = "UPDATE access_settings SET value_json=?,revision=?" + metadata +
    " WHERE key=? AND revision=? AND " + guard.sql;
  const result = await env.DB.batch([
    statement(env.DB, sql, JSON.stringify(value), next, ...values, key, expected,
      ...guard.values),
    recordAudit(env.DB, key, next, actor, action)
  ]);
  if (!result[0].meta.changes) return null;
  return recordValue({ key, value_json: JSON.stringify(value), revision: next,
    updated_at: entry.preserveOwner ? entry.updatedAt : now });
}

export async function removeRecord(env, entry, access, guard) {
  const { key, expected, action } = entry;
  const sql = "DELETE FROM access_settings WHERE key=? AND revision=? AND " + guard.sql;
  const result = await env.DB.batch([
    recordAudit(env.DB, key, expected, access.user.id, action, guard.sql, guard.values),
    statement(env.DB, sql, key, expected, ...guard.values)
  ]);
  return Boolean(result[1].meta.changes);
}
