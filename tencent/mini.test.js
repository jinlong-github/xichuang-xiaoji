import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { database } from "./postgres.js";
import { passwordHash } from "./password.js";
import { login, resolveIdentity, logout } from "./auth.js";
import { handleMiniApi } from "./mini-api.js";
import { exchangeCode } from "./mini/wechat.js";
import { provision } from "./accounts.js";
import { createMarkdown } from "../demo/markdown.js";
import { call, fixture, png } from "../tests/access-fixtures.mjs";

const appid = "wx0123456789abcdef";
const emails = ["owner@example.test", "member@example.test"];
const secret = "test-only-application-secret";

async function environment(t) {
  const pg = new PGlite();
  t.after(() => pg.close());
  for (const file of ["journal-schema.sql", "login-schema.sql", "mini/schema.sql"]) {
    await pg.exec(await readFile(new URL(file, import.meta.url), "utf8"));
  }
  const query = async (sql, values) => {
    const result = await pg.query(sql, values);
    return { rows: result.rows, rowCount: sql.startsWith("SELECT") ? result.rows.length :
      result.affectedRows, fields: result.fields };
  };
  const DB = database({ query, connect: async () => ({ query, release() {} }) });
  const digest = await passwordHash("test-password", "test-salt");
  for (const email of emails) {
    await pg.query("INSERT INTO login_accounts VALUES ($1,$2,$3,$4)",
      [email + "-id", email, "test-salt", digest]);
  }
  const exchangeWechatCode = async code => ({ appid, openid: "openid-" + code });
  return { ...fixture(), DB, login, resolveIdentity, logout, query,
    exchangeWechatCode, wechatAppId: appid };
}

function mini(env, path, { method = "GET", token, body, headers = {} } = {}) {
  const outgoing = { "X-Xichuang-Client": "miniprogram", ...headers };
  if (token) outgoing.Authorization = "Bearer " + token;
  if (body && !(body instanceof FormData)) {
    outgoing["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  return handleMiniApi(new Request("https://journal.example/api/mini" + path, {
    method, body, headers: outgoing
  }), env);
}
function post(env, path, body, token) { return mini(env, path, { method: "POST", body, token }); }

async function challenge(env, code = "owner") {
  const response = await post(env, "/wechat/login", { code, openid: "ignored-client-openid" });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.ok(result.bindingRequired);
  assert.equal(result.openid, undefined);
  return result.ticket;
}

async function bind(env, code = "owner", email = emails[0]) {
  const ticket = await challenge(env, code);
  const response = await post(env, "/wechat/bind", { ticket, email, password: "test-password" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Set-Cookie"), null);
  return (await response.json()).token;
}

async function webAdmin(env) {
  const signed = await call(env, "/api/login", { method: "POST",
    body: { email: emails[0], password: "test-password" } });
  const headers = { cookie: signed.response.headers.get("set-cookie").split(";")[0] };
  await call(env, "/api/session/claim-admin", { method: "POST", headers, body: {} });
  return headers;
}

async function upload(env, token, noteId = "draft:native", path = "photo.png") {
  const body = new FormData();
  body.set("file", png().slice(0, undefined, "application/octet-stream"), path);
  body.set("noteId", noteId);
  body.set("path", path);
  const response = await post(env, "/uploads", body, token);
  assert.equal(response.status, 201);
  return (await response.json()).upload;
}

function payload(assets = [], revision = null) {
  return { path: "native.md", source: createMarkdown({ title: "海边的一页", date: "2026-01-02",
    place: "海边", tags: ["日常"], body: "记住今天。\n" +
      assets.map(asset => "![](" + asset.path + ")").join("\n") }),
  fields: { mine: "记住今天。", yours: "" }, published: false, revision,
  assets: assets.map(asset => ({ id: asset.id })) };
}
function put(env, token, body) {
  return mini(env, "/notes/draft%3Anative", { method: "PUT", token, body });
}

test("WeChat code exchange uses only server credentials and never returns session_key",
async () => {
  const config = { WECHAT_APPID: appid, WECHAT_APP_SECRET: secret };
  const result = await exchangeCode("valid-code-123", config, async (url, options) => {
    assert.equal(url.origin, "https://api.weixin.qq.com");
    assert.equal(url.searchParams.get("secret"), secret);
    assert.equal(url.searchParams.get("js_code"), "valid-code-123");
    assert.equal(options.redirect, "error");
    return Response.json({ openid: "verified-openid", session_key: "never-exposed" });
  });
  assert.deepEqual(result, { appid, openid: "verified-openid" });
  await assert.rejects(exchangeCode("valid-code", config,
    async () => Response.json({ errcode: 40029 })), { status: 401 });
  await assert.rejects(exchangeCode("valid-code", config,
    async () => { throw Error("provider secret URL must not escape"); }), { status: 503 });
  await assert.rejects(exchangeCode("x", config), { status: 400 });
});

test("binding is explicit, one-time, unique, expired-safe, and separated from browser auth",
async t => {
  const env = await environment(t), web = await webAdmin(env);
  const ticket = await challenge(env);
  const forged = await post(env, "/wechat/bind", {
    ticket, email: emails[0], password: "wrong", openid: "forged"
  });
  assert.equal(forged.status, 401);
  const response = await post(env, "/wechat/bind",
    { ticket, email: emails[0], password: "test-password" });
  const token = (await response.json()).token;
  assert.match(token, /^[\w-]{43}$/);
  assert.equal((await post(env, "/wechat/bind",
    { ticket, email: emails[0], password: "test-password" })).status, 401);
  assert.equal((await mini(env, "/session", { token: web.cookie.split("=")[1] })).status, 401);
  assert.equal((await mini(env, "/session", { headers: web })).status, 403);
  assert.equal((await call(env, "/api/session", {
    headers: { cookie: "__Host-xichuang=" + token }
  })).body.authenticated, false);
  const other = await challenge(env, "other-wechat");
  assert.equal((await post(env, "/wechat/bind", {
    ticket: other, email: emails[0], password: "test-password"
  })).status, 409);
  const expired = await challenge(env, "expired");
  await env.query("UPDATE mini_bind_tickets SET expires_at=0");
  assert.equal((await post(env, "/wechat/bind", {
    ticket: expired, email: emails[1], password: "test-password"
  })).status, 401);
  const repeat = await post(env, "/wechat/login", { code: "owner" });
  assert.match((await repeat.json()).token, /^[\w-]{43}$/);
  const oldLogin = await post(env, "/login", { email: emails[0], password: "test-password" });
  assert.equal(oldLogin.status, 401);
});

test("existing binding cannot be reassigned; password reset requires proof again", async t => {
  const env = await environment(t);
  await bind(env);
  await env.query("UPDATE mini_wechat_bindings SET account_digest='stale'");
  const ticket = await challenge(env);
  assert.equal((await post(env, "/wechat/bind", {
    ticket, email: emails[1], password: "test-password"
  })).status, 409);
  const newTicket = await challenge(env);
  const restored = await post(env, "/wechat/bind", {
    ticket: newTicket, email: emails[0], password: "test-password"
  });
  const token = (await restored.json()).token;
  await provision(env.DB, "reset", emails[0]);
  assert.equal((await mini(env, "/session", { token })).status, 401);
  assert.ok(await challenge(env));
});

test("native photo upload and JSON note commit share Web data, ACLs, and revision conflicts",
async t => {
  const env = await environment(t), web = await webAdmin(env);
  const token = await bind(env), guest = await bind(env, "member", emails[1]);
  const asset = await upload(env, token);
  assert.equal((await put(env, guest, payload([asset]))).status, 409);
  const created = await put(env, token, payload([asset]));
  assert.equal(created.status, 201);
  const note = (await created.json()).note;
  assert.equal((await env.query("SELECT * FROM mini_uploads")).rows.length, 0);
  const view = await mini(env, "/notes/draft%3Anative", { token });
  assert.equal((await view.json()).note.assets.length, 1);
  const webNotes = (await call(env, "/api/notes", { headers: web })).body.notes;
  assert.equal(webNotes[0].revision, note.revision);
  assert.equal((await mini(env, "/notes/draft%3Anative", { token: guest })).status, 404);
  assert.equal((await mini(env, "/photos/" + asset.id, { token: guest })).status, 404);
  assert.equal((await mini(env, "/photos/" + asset.id, { token })).status, 200);
  assert.equal((await put(env, token, payload([asset]))).status, 409);
  assert.equal((await mini(env, "/notes?q=" + encodeURIComponent("海边"), { token })).status, 200);
  const escaped = await mini(env, "/notes?q=%25", { token });
  assert.equal((await escaped.json()).notes.length, 0);
  await env.query("UPDATE access_users SET enabled=0 WHERE subject=$1", [emails[0] + "-id"]);
  assert.equal((await mini(env, "/notes/draft%3Anative", { token })).status, 404);
  assert.equal((await put(env, token, payload([asset], note.revision))).status, 403);
});

test("staged photos are owned, scoped to a note, expiring, and safe to cancel after commit",
async t => {
  const env = await environment(t);
  await webAdmin(env);
  const token = await bind(env);
  const asset = await upload(env, token, "another-note");
  assert.equal((await put(env, token, payload([asset]))).status, 409);
  const expiring = await upload(env, token);
  await env.query("UPDATE mini_uploads SET expires_at=0 WHERE id=$1", [expiring.id]);
  assert.equal((await put(env, token, payload([expiring]))).status, 409);
  const valid = await upload(env, token);
  const created = await put(env, token, payload([valid]));
  assert.equal(created.status, 201);
  const cancelled = await mini(env, "/uploads/" + valid.id, { method: "DELETE", token });
  assert.equal(cancelled.status, 200);
  assert.equal((await mini(env, "/photos/" + valid.id, { token })).status, 200);
  const session = await mini(env, "/session", { token });
  assert.equal((await session.json()).canAdmin, true);
  await post(env, "/logout", {}, token);
  assert.equal((await mini(env, "/notes", { token })).status, 401);
});

test("binding and upload claims recheck expiry inside the commit transaction", async t => {
  const env = await environment(t);
  await webAdmin(env);
  const ticket = await challenge(env);
  const batch = env.DB.batch.bind(env.DB);
  env.DB.batch = async statements => {
    if (statements[0]?.sql.startsWith("INSERT INTO mini_wechat_bindings")) {
      await env.query("UPDATE mini_bind_tickets SET expires_at=0");
    }
    return batch(statements);
  };
  const rejected = await post(env, "/wechat/bind",
    { ticket, email: emails[0], password: "test-password" });
  assert.equal(rejected.status, 409);
  assert.equal((await env.query("SELECT * FROM mini_wechat_bindings")).rows.length, 0);
  env.DB.batch = batch;
  const token = await bind(env);
  const asset = await upload(env, token);
  env.DB.batch = async statements => {
    if (statements[0]?.sql.startsWith("INSERT INTO access_notes")) {
      await env.query("UPDATE mini_uploads SET expires_at=0");
    }
    return batch(statements);
  };
  assert.equal((await put(env, token, payload([asset]))).status, 409);
  assert.equal((await env.query("SELECT * FROM access_photos")).rows.length, 0);
  env.DB.batch = batch;
  await env.query("DELETE FROM mini_wechat_bindings");
  assert.equal((await mini(env, "/session", { token })).status, 401);
});

test("all journal batches acquire the same transaction lock before evaluating guards", async () => {
  const sql = [];
  const client = { query: async text => { sql.push(text); return { rowCount: 1 }; },
    release() {} };
  const db = database({ connect: async () => client });
  await db.batch([db.prepare("DELETE FROM mini_uploads WHERE id=?").bind("test-id")]);
  assert.deepEqual(sql, ["BEGIN", "SELECT pg_advisory_xact_lock(471028)",
    "DELETE FROM mini_uploads WHERE id=$1", "COMMIT"]);
});

test("cancelling an upload before commit prevents publishing a deleted object", async t => {
  const env = await environment(t);
  await webAdmin(env);
  const token = await bind(env);
  const asset = await upload(env, token);
  const batch = env.DB.batch.bind(env.DB);
  let cancelled = false;
  env.DB.batch = async statements => {
    if (!cancelled && statements[0]?.sql.startsWith("INSERT INTO access_notes")) {
      cancelled = true;
      assert.equal((await mini(env, "/uploads/" + asset.id,
        { method: "DELETE", token })).status, 200);
    }
    return batch(statements);
  };
  assert.equal((await put(env, token, payload([asset]))).status, 409);
  assert.equal((await env.query("SELECT * FROM access_notes")).rows.length, 0);
  assert.equal((await env.query("SELECT * FROM access_photos")).rows.length, 0);
});
