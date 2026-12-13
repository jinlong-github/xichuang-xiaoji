import { json, statement } from "./http.js";
import { requireAdmin } from "./identity.js";

const prefix = "maintenance:photo:";
const insert = "INSERT INTO access_settings (key,value_json,revision,updated_by,updated_at) " +
  "SELECT ?,?,?,?,?";

// Run in the same batch as the guarded note mutation, before the old photo rows disappear.
export function enqueuePhotos(db, keys, guard, values) {
  if (!keys.length) return [];
  const id = crypto.randomUUID();
  const payload = JSON.stringify({ keys, failures: 0 });
  return [statement(db, insert + " WHERE " + guard, prefix + id, payload, id,
    "maintenance", Date.now(), ...values)];
}

async function removeObjects(env, keys) {
  const failed = [];
  for (const key of keys) {
    try {
      if (!key.startsWith("notes/")) throw new Error("Unexpected object namespace");
      await env.BUCKET.delete(key);
    } catch {
      failed.push(key);
    }
  }
  return failed;
}

export async function discardUploads(env, keys) {
  const failed = await removeObjects(env, keys);
  if (!failed.length) return;
  try {
    await enqueuePhotos(env.DB, failed, "1=1", [])[0].run();
  } catch {
    console.error("photo_cleanup_enqueue_failed");
  }
}

async function retry(env, row) {
  const job = JSON.parse(row.value_json);
  const failed = await removeObjects(env, job.keys);
  if (!failed.length) {
    await statement(env.DB, "DELETE FROM access_settings WHERE key=? AND revision=?",
      row.key, row.revision).run();
    return true;
  }
  const failures = job.failures + 1;
  const delay = Math.min(3600000, 15000 * 2 ** Math.min(8, failures));
  const sql = "UPDATE access_settings SET value_json=?,revision=?,updated_at=? " +
    "WHERE key=? AND revision=?";
  await statement(env.DB, sql, JSON.stringify({ keys: failed, failures }), crypto.randomUUID(),
    Date.now() + delay, row.key, row.revision).run();
  console.error(JSON.stringify({ event: "photo_cleanup_retry", failures, count: failed.length }));
  return false;
}

// A failed maintenance operation must never turn an already committed write into a retry.
export async function drainPhotos(env) {
  try {
    const sql = "SELECT key,value_json,revision FROM access_settings " +
      "WHERE key LIKE ? AND updated_at<=? ORDER BY updated_at,key LIMIT 2";
    const { results } = await statement(env.DB, sql, prefix + "%", Date.now()).all();
    let completed = 0;
    for (const row of results) {
      if (await retry(env, row)) completed++;
    }
    return { checked: results.length, completed };
  } catch {
    console.error("photo_cleanup_unavailable");
    return null;
  }
}

export async function maintainPhotos(env, access) {
  requireAdmin(access);
  const result = await drainPhotos(env);
  if (!result) return json({ error: "照片清理暂不可用。" }, 503);
  const sql = "SELECT COUNT(*) AS pending FROM access_settings WHERE key LIKE ?";
  const row = await statement(env.DB, sql, prefix + "%").first();
  return json({ ...result, pending: Number(row.pending) });
}
