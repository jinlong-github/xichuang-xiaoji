import { bodyJson, json, reject, statement } from "../../server/http.js";
import { throttle } from "../../server/attempts.js";
import { verifiedAccount } from "../auth.js";
import { exchangeCode } from "./wechat.js";
import { lifetime, ticketLifetime, token, ticketHash, sessionWrite } from "./credentials.js";

async function binding(db, identity) {
  return statement(db, "SELECT a.* FROM mini_wechat_bindings b JOIN login_accounts a " +
    "ON a.subject=b.subject AND a.digest=b.account_digest WHERE b.appid=? AND b.openid=?",
  identity.appid, identity.openid).first();
}

export async function wechatLogin(request, env) {
  const { code } = await bodyJson(request, 4096);
  const identity = await (env.exchangeWechatCode || exchangeCode)(code);
  await throttle(env.DB, "wx-login:" + identity.appid + ":" + identity.openid, 12);
  const account = await binding(env.DB, identity);
  if (account) {
    const value = token(), expiresAt = Date.now() + lifetime;
    const guard = "EXISTS (SELECT 1 FROM mini_wechat_bindings WHERE appid=? AND openid=? " +
      "AND subject=? AND account_digest=?)";
    const result = await env.DB.batch([
      statement(env.DB, "DELETE FROM login_sessions WHERE expires_at<=?", Date.now()),
      sessionWrite(env.DB, value, account, expiresAt, guard,
        [identity.appid, identity.openid, account.subject, account.digest])
    ]);
    if (!result[1].meta.changes) reject(409, "账号已变化，请重新登录。");
    return json({ token: value, expiresAt });
  }
  const value = token(), expiresAt = Date.now() + ticketLifetime;
  await env.DB.batch([
    statement(env.DB, "DELETE FROM mini_bind_tickets WHERE expires_at<=? OR " +
      "(appid=? AND openid=?)", Date.now(), identity.appid, identity.openid),
    statement(env.DB, "INSERT INTO mini_bind_tickets VALUES (?,?,?,?)",
      ticketHash(value), identity.appid, identity.openid, expiresAt)
  ]);
  return json({ bindingRequired: true, ticket: value, expiresAt });
}

async function ticketRecord(db, value) {
  if (typeof value !== "string" || !/^[\w-]{43}$/.test(value)) reject(400, "绑定凭据无效。");
  const ticket = await statement(db, "SELECT * FROM mini_bind_tickets " +
    "WHERE token_hash=? AND expires_at>?", ticketHash(value), Date.now()).first();
  if (!ticket) reject(401, "绑定已过期或已使用，请重新微信登录。");
  return ticket;
}

function bindingWrites(db, ticket, account, value, expiresAt, now) {
  const eligible = "EXISTS (SELECT 1 FROM mini_bind_tickets WHERE token_hash=? AND expires_at>?)";
  const identity = [ticket.appid, ticket.openid, account.subject, account.digest];
  const match = "EXISTS (SELECT 1 FROM mini_wechat_bindings WHERE appid=? AND openid=? " +
    "AND subject=? AND account_digest=?)";
  return [
    statement(db, "INSERT INTO mini_wechat_bindings " +
      "SELECT ?,?,subject,digest,? FROM login_accounts WHERE subject=? AND digest=? AND " +
      eligible + " ON CONFLICT (appid,openid) DO UPDATE " +
      "SET account_digest=EXCLUDED.account_digest " +
      "WHERE mini_wechat_bindings.subject=EXCLUDED.subject",
    ticket.appid, ticket.openid, now, account.subject, account.digest, ticket.token_hash, now),
    sessionWrite(db, value, account, expiresAt, match + " AND " + eligible,
      [...identity, ticket.token_hash, now]),
    statement(db, "DELETE FROM mini_bind_tickets WHERE token_hash=?", ticket.token_hash)
  ];
}

export async function bindWechat(request, env) {
  const input = await bodyJson(request, 4096);
  const ticket = await ticketRecord(env.DB, input.ticket);
  await throttle(env.DB, "wx-bind:" + ticket.token_hash, 5);
  const proof = new Request(request.url, { method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: input.email, password: input.password }) });
  const account = await verifiedAccount(proof, env.DB);
  const now = Date.now(), value = token(), expiresAt = now + lifetime;
  let result;
  try {
    result = await env.DB.batch(bindingWrites(env.DB, ticket, account, value, expiresAt, now));
  } catch (error) {
    if (error.code === "23505") reject(409, "账号已绑定其他微信，请联系管理员解除旧绑定。");
    throw error;
  }
  if (!result[1].meta.changes) reject(409, "绑定已变化或已使用，请重新微信登录。");
  return json({ token: value, expiresAt });
}
