import { bodyJson, json, reject, statement, audit } from "./http.js";
import { permissionsFromMask } from "../demo/permissions.js";
import { userPermissionMask } from "./grants.js";

export const memberSlots = ["longlong", "jingjing"];

export function identity(request) {
  const id = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email");
  if (!id || !email || id.length > 200 || email.length > 320) return null;
  return { id, email: email.toLowerCase() };
}

export async function session(request, env) {
  const person = identity(request);
  const empty = { authenticated: false, user: null, canWrite: false, canAdmin: false,
    canReadPrivate: false, permissions: permissionsFromMask(0) };
  if (!person) return { ...empty, canClaimAdmin: false };
  const row = await statement(env.DB,
    "SELECT u.slot,u.enabled,g.mask FROM access_users u " +
    "LEFT JOIN access_permissions g ON g.slot=u.slot WHERE u.subject=?", person.id).first();
  const enabled = Boolean(row?.enabled);
  const role = !enabled ? "guest" : row.slot === "admin" ? "admin" : "member";
  let canClaimAdmin = false;
  if (env.ACCESS_ADMIN_EMAIL?.toLowerCase() === person.email && !row) {
    const admin = await statement(env.DB,
      "SELECT subject FROM access_users WHERE slot='admin'").first();
    canClaimAdmin = !admin;
  }
  const mask = userPermissionMask(row);
  return { authenticated: true, user: { ...person, slot: row?.slot || null, role },
    canReadPrivate: enabled, permissions: permissionsFromMask(mask),
    canWrite: mask !== 0, canAdmin: role === "admin", canClaimAdmin };
}

export function requireIdentity(access) {
  if (!access.authenticated) reject(401, "请先登录。");
}

export function requireWrite(access) {
  requireIdentity(access);
  if (!access.canWrite) reject(403, "当前账户没有修改权限，请联系管理员。");
}

export function requireAdmin(access) {
  requireIdentity(access);
  if (!access.canAdmin) reject(403, "只有管理员可以管理用户。");
}

export async function claimAdmin(request, env, access) {
  requireIdentity(access);
  await bodyJson(request);
  if (env.ACCESS_ADMIN_EMAIL?.toLowerCase() !== access.user.email) {
    reject(403, "仅网站所有者可以初始化管理员。");
  }
  const old = await statement(env.DB, "SELECT subject FROM access_users WHERE slot='admin'")
    .first();
  if (old && old.subject !== access.user.id) reject(409, "管理员已绑定，请联系网站所有者。");
  const now = Date.now();
  const insert = "INSERT OR IGNORE INTO access_users " +
    "(slot,subject,email,enabled,created_at,updated_at) VALUES ('admin',?,?,1,?,?)";
  await statement(env.DB, insert, access.user.id, access.user.email, now, now).run();
  const current = await session(request, env);
  if (!current.canAdmin) reject(409, "管理员初始化未完成，请联系网站所有者。");
  if (!old) await audit(env.DB, access.user.id, "admin.claim", "admin").run();
  return json(current);
}
