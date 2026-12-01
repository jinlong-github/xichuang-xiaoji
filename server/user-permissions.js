import { allPermissionMask, permissionCatalog } from "../demo/permissions.js";
import { bodyJson, json, reject, revision, statement } from "./http.js";
import { requireAdmin } from "./identity.js";
import { fixedMember, readUsers } from "./users.js";

function permissionWrite(env, slot, input, current, actor, next) {
  const bit = permissionCatalog.find(item => item.key === input.key).bit;
  const old = current?.mask ?? allPermissionMask;
  const mask = input.enabled ? old | bit : old & ~bit;
  if (current) {
    return statement(env.DB,
      "UPDATE access_permissions SET mask=?,revision=?,updated_by=?,updated_at=? " +
      "WHERE slot=? AND revision=?", mask, next, actor, Date.now(), slot, current.revision);
  }
  return statement(env.DB, "INSERT INTO access_permissions " +
    "(slot,mask,revision,updated_by,updated_at) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING",
  slot, mask, next, actor, Date.now());
}

function permissionAudit(env, slot, key, next, actor) {
  const sql = "INSERT INTO access_audit (id,actor,action,target,created_at) SELECT ?,?,?,?,? " +
    "WHERE EXISTS (SELECT 1 FROM access_permissions WHERE slot=? AND revision=?)";
  return statement(env.DB, sql, crypto.randomUUID(), actor, "permission.update",
    slot + ":" + key, Date.now(), slot, next);
}

export async function updatePermissions(request, env, access, slot) {
  requireAdmin(access);
  fixedMember(slot);
  const input = await bodyJson(request);
  if (!permissionCatalog.some(item => item.key === input.key)
    || typeof input.enabled !== "boolean") {
    reject(400, "请选择有效的权限开关。");
  }
  const expected = revision(input.revision, true);
  const current = await statement(env.DB,
    "SELECT * FROM access_permissions WHERE slot=?", slot).first();
  if ((current?.revision || null) !== expected) reject(409, "权限已被更新，请刷新后重试。");
  const next = crypto.randomUUID();
  const changed = await env.DB.batch([
    permissionWrite(env, slot, input, current, access.user.id, next),
    permissionAudit(env, slot, input.key, next, access.user.id)
  ]);
  if (!changed[0].meta.changes) reject(409, "权限已被更新，请刷新后重试。");
  const users = await readUsers(env);
  return json({ user: users.find(user => user.slot === slot) });
}
