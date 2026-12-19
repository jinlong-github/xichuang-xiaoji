import { createHash, randomBytes } from "node:crypto";
import { statement } from "../../server/http.js";

export const lifetime = 12 * 3600 * 1000;
export const ticketLifetime = 5 * 60 * 1000;
export const token = () => randomBytes(32).toString("base64url");
export const ticketHash = value => createHash("sha256").update("bind:" + value).digest("hex");
export const sessionHash = value =>
  createHash("sha256").update("miniprogram:" + value).digest("hex");

export function sessionWrite(db, value, account, expiresAt, guard = "1=1", values = []) {
  return statement(db, "INSERT INTO login_sessions (token_hash,subject,expires_at) " +
    "SELECT ?,subject,? FROM login_accounts WHERE subject=? AND digest=? AND (" + guard + ")",
  sessionHash(value), expiresAt, account.subject, account.digest, ...values);
}

export async function nativeIdentity(db, value, appid) {
  if (typeof value !== "string" || !/^[\w-]{43}$/.test(value)) return null;
  return statement(db, "SELECT a.subject AS id,a.email FROM login_sessions s " +
    "JOIN login_accounts a ON a.subject=s.subject WHERE s.token_hash=? AND s.expires_at>? " +
    "AND EXISTS (SELECT 1 FROM mini_wechat_bindings b WHERE b.subject=a.subject " +
    "AND b.account_digest=a.digest AND b.appid=?)",
  sessionHash(value), Date.now(), appid).first();
}
