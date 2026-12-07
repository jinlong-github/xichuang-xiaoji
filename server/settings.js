import { bodyJson, json, reject, revision, statement, validateDomain } from "./http.js";
import { legacyDayValue } from "../demo/date-model.js";
import { session } from "./identity.js";
import { permissionGuard, requirePermissions } from "./grants.js";

const required = ["anniversaryManage"];
const writer = permissionGuard(required);

export async function getAnniversary(env) {
  const row = await env.DB.prepare("SELECT * FROM access_settings WHERE key='anniversary'")
    .first();
  return json({ value: row ? JSON.parse(row.value_json) : null, revision: row?.revision || null });
}

function settingWrite(env, value, expected, next, actor) {
  const now = Date.now();
  if (expected) {
    const sql = "UPDATE access_settings SET value_json=?,revision=?,updated_by=?,updated_at=? " +
      "WHERE key='anniversary' AND revision=? AND " + writer;
    return statement(env.DB, sql, JSON.stringify(value), next, actor, now, expected, actor);
  }
  const sql = "INSERT INTO access_settings " +
    "(key,value_json,revision,updated_by,updated_at) SELECT 'anniversary',?,?,?,? WHERE " +
    writer + " ON CONFLICT DO NOTHING";
  return statement(env.DB, sql, JSON.stringify(value), next, actor, now, actor);
}

function settingAudit(env, next, actor) {
  const sql = "INSERT INTO access_audit (id,actor,action,target,created_at) SELECT ?,?,?,?,? " +
    "WHERE EXISTS (SELECT 1 FROM access_settings WHERE key='anniversary' AND revision=?)";
  return statement(env.DB, sql, crypto.randomUUID(), actor, "anniversary.update",
    "anniversary", Date.now(), next);
}

export async function setAnniversary(request, env, access) {
  requirePermissions(access, required);
  const input = await bodyJson(request);
  const expected = revision(input.revision, true);
  const value = request.method === "DELETE" ? null :
    validateDomain(() => legacyDayValue(input.value));
  const next = crypto.randomUUID();
  const result = await env.DB.batch([
    settingWrite(env, value, expected, next, access.user.id),
    settingAudit(env, next, access.user.id)
  ]);
  if (!result[0].meta.changes) {
    requirePermissions(await session(request, env), required);
    reject(409, "纪念日已被更新，请刷新后重试。");
  }
  return json({ value, revision: next });
}
