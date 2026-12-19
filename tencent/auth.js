import { throttle } from "../server/attempts.js";
import { createHash, randomBytes } from "node:crypto";
import { bodyJson, json, reject, statement } from "../server/http.js";
import { matches } from "./password.js";

const name = "__Host-xichuang";
const lifetime = 12 * 3600;
const digest = value => createHash("sha256").update(value).digest("hex");

function cookieToken(request) {
  const cookies = (request.headers.get("cookie") || "").split(/;\s*/);
  const tokens = cookies.filter(pair => pair.startsWith(name + "="));
  const token = tokens.length === 1 && tokens[0].slice(name.length + 1);
  return typeof token === "string" && /^[\w-]{43}$/.test(token) ? token : null;
}

function cookieResponse(value, age) {
  const response = json({ ok: true });
  response.headers.set("Set-Cookie", name + "=" + value + "; Path=/; Secure; HttpOnly;" +
    " SameSite=Lax; Max-Age=" + age);
  return response;
}

function scopedDigest(token, native) {
  return digest(native ? "miniprogram:" + token : token);
}

export async function resolveSessionToken(db, token, native = false) {
  if (typeof token !== "string" || !/^[\w-]{43}$/.test(token)) return null;
  return statement(db, "SELECT a.subject AS id,a.email FROM login_sessions s " +
    "JOIN login_accounts a ON a.subject=s.subject WHERE s.token_hash=? AND s.expires_at>?",
  scopedDigest(token, native), Date.now()).first();
}

export function resolveIdentity(request, db) {
  return resolveSessionToken(db, cookieToken(request));
}

const dummy = { salt: "unregistered-account", digest: "0".repeat(128) };
let verifying = false;

async function verifyPassword(password, account) {
  if (verifying) reject(503, "正在验证另一笔登录，请稍后重试。");
  verifying = true;
  try {
    return await matches(password, account ?? dummy);
  } finally {
    verifying = false;
  }
}

export async function verifiedAccount(request, db) {
  const { email, password } = await bodyJson(request, 4096);
  if (typeof email !== "string" || email.length > 320 || typeof password !== "string" ||
    password.length > 256 || !password.length) reject(400, "请填写邮箱和密码。");
  const account = await statement(db, "SELECT * FROM login_accounts WHERE email=?",
    email.trim().toLowerCase()).first();
  await throttle(db, "login:" + (account?.subject ?? "unknown"), 10);
  const verified = await verifyPassword(password, account);
  if (!verified || !account) reject(401, "邮箱或密码错误。");
  return account;
}

export async function issueSession(request, db, native = false) {
  const account = await verifiedAccount(request, db);
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  const writes = await db.batch([
    statement(db, "DELETE FROM login_sessions WHERE expires_at<=?", now),
    statement(db, "INSERT INTO login_sessions (token_hash,subject,expires_at) " +
      "SELECT ?,subject,? FROM login_accounts WHERE subject=? AND digest=?",
    scopedDigest(token, native), now + lifetime * 1000, account.subject, account.digest)
  ]);
  if (!writes[1].meta.changes) reject(401, "凭据已更新，请重新登录。");
  return { token, expiresAt: now + lifetime * 1000 };
}

export async function login(request, db) {
  const { token } = await issueSession(request, db);
  return cookieResponse(token, lifetime);
}

export async function revokeSession(db, token, native = false) {
  if (token) await statement(db, "DELETE FROM login_sessions WHERE token_hash=?",
    scopedDigest(token, native)).run();
}

export async function logout(request, db) {
  await revokeSession(db, cookieToken(request));
  return cookieResponse("", 0);
}
