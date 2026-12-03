import { bodyJson, json, reject, revision, statement } from "./http.js";
import { session } from "./identity.js";
import { permissionGuard, requirePermissions } from "./grants.js";
import { wishPrefix, enabledUser, createRecord, updateRecord } from "./room-records.js";
import { knownDecor, availableDecor, decorRequirements } from "../demo/decor-catalog.js";

const key = "room.decor";
const required = ["notesEdit"];

async function snapshot(env, access) {
  const sql = "SELECT s.key,s.value_json,s.revision," +
    "(SELECT COUNT(*) FROM access_notes) AS memories FROM (SELECT 1 AS seed) base " +
    "LEFT JOIN access_settings s ON (s.key LIKE ? OR s.key=?) WHERE " + enabledUser +
    " ORDER BY s.key";
  const { results } = await statement(env.DB, sql, wishPrefix + "%", key, access.user.id).all();
  if (!results.length) reject(403, "当前账户不能访问此双人空间内容。");
  const row = results.find(item => item.key === key);
  const stored = row ? JSON.parse(row.value_json) : {};
  const earned = knownDecor(stored.earned);
  const completed = results.filter(item => item.key?.startsWith(wishPrefix) &&
    JSON.parse(item.value_json).done === true);
  return { earned, equipped: knownDecor(stored.equipped).filter(id => earned.includes(id)),
    revision: row?.revision ?? null, completed,
    progress: { memories: Number(results[0].memories), wishes: completed.length } };
}

function view(state) {
  return { progress: state.progress, earned: state.earned, equipped: state.equipped,
    available: availableDecor(state.progress, state.earned), revision: state.revision };
}

function validateSelection(input) {
  if (!Object.hasOwn(input, "revision")) reject(400, "缺少有效版本，请刷新后重试。");
  const expected = revision(input.revision, true);
  const equipped = knownDecor(input.equipped);
  if (!Array.isArray(input.equipped) || equipped.length !== input.equipped.length) {
    reject(400, "请选择有效的小屋装饰。");
  }
  return { expected, equipped };
}

// Prove eligibility again in the same transaction as the write. Only newly earned items
// need evidence. Checking wish revisions is portable between SQLite and PostgreSQL.
function eligibilityGuard(access, state, equipped) {
  const need = decorRequirements(equipped.filter(id => !state.earned.includes(id)));
  let sql = permissionGuard(required);
  const values = [access.user.id];
  if (need.memories) {
    sql += " AND (SELECT COUNT(*) FROM access_notes)>=?";
    values.push(need.memories);
  }
  for (const row of state.completed.slice(0, need.wishes)) {
    sql += " AND EXISTS (SELECT 1 FROM access_settings WHERE key=? AND revision=?)";
    values.push(row.key, row.revision);
  }
  return { sql, values };
}

async function conflict(request, env) {
  const access = await session(request, env);
  requirePermissions(access, required);
  reject(409, "小屋或解锁条件已变化，请同步后重新布置。");
}

async function saveDecor(request, env, access) {
  requirePermissions(access, required);
  const { expected, equipped } = validateSelection(await bodyJson(request, 4096));
  const state = await snapshot(env, access);
  if (state.revision !== expected) return conflict(request, env);
  const available = availableDecor(state.progress, state.earned);
  if (equipped.some(id => !available.includes(id))) reject(409, "装饰尚未解锁。");
  const value = { earned: knownDecor([...state.earned, ...equipped]), equipped };
  const entry = { key, value, expected, prefix: key, action: "room.decor.update" };
  const guard = eligibilityGuard(access, state, equipped);
  const saved = expected ? await updateRecord(env, entry, access, guard) :
    await createRecord(env, entry, access, guard, 1);
  if (!saved) return conflict(request, env);
  return json({ decor: view({ ...state, ...value, revision: saved.revision }) });
}

export async function routeDecor(request, env, access) {
  if (request.method === "GET") return json({ decor: view(await snapshot(env, access)) });
  if (request.method === "PUT") return saveDecor(request, env, access);
  return json({ error: "接口不存在或不支持此操作。" }, 404);
}
