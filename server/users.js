import { audit, bodyJson, json, reject, statement } from "./http.js";
import { memberSlots, requireAdmin, requireIdentity, session } from "./identity.js";
import { configuredPermissions } from "./grants.js";

export async function readUsers(env) {
  const records = await env.DB.prepare("SELECT * FROM access_users").all();
  const invitations = await env.DB.prepare("SELECT slot,expires_at FROM access_invites").all();
  const grants = await env.DB.prepare("SELECT * FROM access_permissions").all();
  return ["admin", ...memberSlots].map(slot => {
    const user = records.results.find(row => row.slot === slot);
    const invite = invitations.results.find(row => row.slot === slot);
    const grant = grants.results.find(row => row.slot === slot);
    return { slot, role: slot === "admin" ? "admin" : "member", id: user?.subject || null,
      email: user?.email || null, enabled: Boolean(user?.enabled),
      permissions: configuredPermissions(slot, grant), permissionRevision: grant?.revision || null,
      hasInvite: Boolean(invite && invite.expires_at > Date.now()),
      inviteExpiresAt: invite?.expires_at || null };
  });
}

export async function listUsers(env, access) {
  requireAdmin(access);
  return json({ users: await readUsers(env) });
}

export async function tokenHash(token) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, "0")).join("");
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-")
    .replaceAll("/", "_").replaceAll("=", "");
}

export function fixedMember(slot) {
  if (!memberSlots.includes(slot)) reject(400, "只能管理 longlong 和 jingjing 两个成员席位。");
}

export async function inviteUser(request, env, access, slot) {
  requireAdmin(access);
  fixedMember(slot);
  await bodyJson(request);
  const token = newToken();
  const hash = await tokenHash(token);
  const expiresAt = Date.now() + 86400000;
  const vacant = "NOT EXISTS (SELECT 1 FROM access_users WHERE slot=?)";
  const sql = "INSERT INTO access_invites (slot,token_hash,expires_at,created_by) " +
    "SELECT ?,?,?,? WHERE " + vacant + " " +
    "ON CONFLICT(slot) DO UPDATE SET token_hash=excluded.token_hash," +
    "expires_at=excluded.expires_at,created_by=excluded.created_by WHERE " + vacant;
  const log = "INSERT INTO access_audit (id,actor,action,target,created_at) SELECT ?,?,?,?,? " +
    "WHERE EXISTS (SELECT 1 FROM access_invites WHERE token_hash=?)";
  const result = await env.DB.batch([
    statement(env.DB, sql, slot, hash, expiresAt, access.user.id, slot, slot),
    statement(env.DB, log, crypto.randomUUID(), access.user.id,
      "invite.create", slot, Date.now(), hash)
  ]);
  if (!result[0].meta.changes) reject(409, "此席位已绑定，请先撤销原成员再创建邀请。");
  return json({ token, expiresAt });
}

export async function updateUser(request, env, access, slot) {
  requireAdmin(access);
  fixedMember(slot);
  const value = await bodyJson(request);
  if (typeof value.enabled !== "boolean") reject(400, "请指定启用或停用。");
  const sql = "UPDATE access_users SET enabled=?,updated_at=? WHERE slot=?";
  const writes = [statement(env.DB, sql, Number(value.enabled), Date.now(), slot)];
  if (!value.enabled) writes.push(statement(env.DB,
    "DELETE FROM access_invites WHERE slot=? AND EXISTS " +
    "(SELECT 1 FROM access_users WHERE slot=? AND enabled=0)", slot, slot));
  const result = await env.DB.batch(writes);
  if (!result[0].meta.changes) reject(404, "此成员尚未绑定。");
  await audit(env.DB, access.user.id, value.enabled ? "user.enable" : "user.disable", slot).run();
  return listUsers(env, access);
}

export async function revokeUser(request, env, access, slot) {
  requireAdmin(access);
  fixedMember(slot);
  await bodyJson(request);
  await env.DB.batch([
    statement(env.DB, "DELETE FROM access_users WHERE slot=?", slot),
    statement(env.DB, "DELETE FROM access_invites WHERE slot=?", slot),
    audit(env.DB, access.user.id, "user.revoke", slot)
  ]);
  return listUsers(env, access);
}

async function countAttempt(env, subject) {
  const now = Date.now();
  const cutoff = now - 900000;
  const sql = "INSERT INTO access_rate_limits (key,failures,window_start) VALUES (?,1,?) " +
    "ON CONFLICT(key) DO UPDATE SET failures=CASE WHEN window_start<? THEN 1 ELSE failures+1 END," +
    "window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END";
  const key = "invite:" + subject;
  await statement(env.DB, sql, key, now, cutoff, cutoff).run();
  const row = await statement(env.DB,
    "SELECT failures FROM access_rate_limits WHERE key=?", key).first();
  if (row.failures > 10) reject(429, "尝试次数过多，请 15 分钟后重试。");
}

async function bindInvite(env, access, token) {
  const now = Date.now();
  const hash = await tokenHash(token);
  const sql = "INSERT INTO access_users (slot,subject,email,enabled,created_at,updated_at) " +
    "SELECT slot,?,?,1,?,? FROM access_invites WHERE token_hash=? AND expires_at>? " +
    "ON CONFLICT(slot) DO UPDATE SET subject=excluded.subject,email=excluded.email,enabled=1," +
    "created_at=excluded.created_at,updated_at=excluded.updated_at";
  const consume = "DELETE FROM access_invites WHERE token_hash=? AND EXISTS " +
    "(SELECT 1 FROM access_users u WHERE u.slot=access_invites.slot AND u.subject=?)";
  const result = await env.DB.batch([
    statement(env.DB, sql, access.user.id, access.user.email, now, now, hash, now),
    statement(env.DB, consume, hash, access.user.id)
  ]);
  if (!result[0].meta.changes) reject(400, "邀请已失效、过期或已被使用。");
}

export async function acceptInvite(request, env, access) {
  requireIdentity(access);
  await countAttempt(env, access.user.id);
  const value = await bodyJson(request);
  if (typeof value.token !== "string" || !/^[\w-]{43}$/.test(value.token)) {
    reject(400, "邀请格式无效。");
  }
  if (access.user.slot) reject(409, "这个账号已经绑定席位，不能再领取其他身份。");
  try {
    await bindInvite(env, access, value.token);
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) reject(409, "这个账号已绑定其他席位。");
    throw error;
  }
  const current = await session(request, env);
  await audit(env.DB, access.user.id, "invite.accept", current.user.slot).run();
  return json(current);
}
