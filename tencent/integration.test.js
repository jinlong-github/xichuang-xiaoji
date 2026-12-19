import COS from "cos-nodejs-sdk-v5";
import { bucket } from "./cos.js";
import { provision } from "./accounts.js";
import { importJournal } from "./journal-import.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { database } from "./postgres.js";
import { passwordHash } from "./password.js";
import { resolveIdentity, login, logout } from "./auth.js";
import { staticSite } from "./static.js";
import { handleMiniApi } from "./mini-api.js";
import { call, claim, fixture, noteForm, people, png, write } from "../tests/access-fixtures.mjs";

async function environment(t) {
  const pg = new PGlite();
  t.after(() => pg.close());
  for (const file of ["journal-schema.sql", "login-schema.sql"]) {
    await pg.exec(await readFile(new URL(file, import.meta.url), "utf8"));
  }
  const query = async (sql, values) => {
    const r = await pg.query(sql, values);
    return { rows: r.rows, rowCount: sql.startsWith("SELECT") ? r.rows.length : r.affectedRows,
      fields: r.fields };
  };
  const DB = database({ query, connect: async () => ({ query, release() {} }) });
  const digest = await passwordHash("test-password", "test-salt");
  for (const email of ["owner@example.test", "member@example.test"]) {
    await pg.query("INSERT INTO login_accounts VALUES ($1,$2,$3,$4)",
      [email + "-id", email, "test-salt", digest]);
  }
  return { ...fixture(), DB, login, resolveIdentity, logout, query };
}

async function signIn(env, email, password = "test-password") {
  const response = await call(env, "/api/login", { method: "POST",
    body: { email, password } });
  assert.equal(response.status, 200);
  const cookie = response.response.headers.get("Set-Cookie");
  for (const flag of ["__Host-", "Secure", "HttpOnly", "Path=/", "SameSite=Lax"]) {
    assert.ok(cookie.includes(flag));
  }
  return { cookie: cookie.split(";")[0] };
}

function post(env, path, headers, body = {}) {
  return call(env, path, { method: "POST", headers, body });
}

test("static site serves cinematic WebP bytes and preserves GET/HEAD behavior", async () => {
  const serve = await staticSite();
  const path = "/assets/entrance-cinematic.webp";
  const expected = await readFile(new URL("../demo" + path, import.meta.url));
  const image = await serve(path, "GET");
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("Content-Type"), "image/webp");
  assert.equal(image.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(expected.subarray(0, 4).toString(), "RIFF");
  assert.equal(expected.subarray(8, 12).toString(), "WEBP");
  assert.ok(expected.length <= 250000);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), expected);
  const head = await serve(path, "HEAD");
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("Content-Type"), "image/webp");
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  assert.equal(head.headers.get("Content-Length"), String(expected.length));
  const tag = image.headers.get("ETag");
  assert.match(tag, /^"[a-f0-9]{64}"$/);
  assert.equal(head.headers.get("ETag"), tag);
  const unchanged = await serve(path, "GET", new Headers({ "If-None-Match": 'W/' + tag }));
  assert.equal(unchanged.status, 304);
  assert.equal(unchanged.headers.get("ETag"), tag);
  assert.equal((await unchanged.arrayBuffer()).byteLength, 0);
  const changed = await serve(path, "GET", new Headers({ "If-None-Match": '"other"' }));
  assert.equal(changed.status, 200);
  assert.equal((await changed.arrayBuffer()).byteLength, expected.length);
  const portrait = await serve("/assets/couple-portrait.webp", "GET");
  assert.equal(portrait.status, 200);
  assert.equal(portrait.headers.get("Content-Type"), "image/webp");
  const photoBytes = new Uint8Array(await portrait.arrayBuffer());
  assert.equal(new TextDecoder().decode(photoBytes.subarray(8, 12)), "WEBP");
  const jpeg = await serve("/assets/seaside.jpg", "HEAD");
  assert.equal(jpeg.headers.get("Content-Type"), "image/jpeg");
  const css = await serve("/styles.css", "HEAD");
  assert.equal(css.headers.get("Content-Type"), "text/css; charset=utf-8");
  assert.equal((await serve(path, "POST")).status, 404);
  assert.equal((await serve("/assets/missing.png", "GET")).status, 404);
  assert.equal((await serve("/assets/entrance-cinematic.png", "GET")).status, 404);
  assert.equal((await serve("/../README.md", "GET")).status, 404);
});

test("PostgreSQL journal uses only a verified local session", async t => {
  const env = await environment(t);
  const forged = { "oai-authenticated-user-id": "owner@example.test-id",
    "oai-authenticated-user-email": "owner@example.test" };
  assert.equal((await post(env, "/api/session/claim-admin", forged)).status, 401);
  const admin = await signIn(env, "owner@example.test");
  assert.equal((await post(env, "/api/session/claim-admin", admin)).body.canAdmin, true);
  const invite = await post(env, "/api/users/longlong/invite", admin);
  const member = await signIn(env, "member@example.test");
  const accept = await post(env, "/api/invites/accept", member, { token: invite.body.token });
  assert.equal(accept.body.user?.slot, "longlong");
  const note = await call(env, "/api/notes/one", { method: "PUT", headers: member,
    body: noteForm() });
  assert.equal(note.status, 201);
  assert.equal((await call(env, "/api/notes", { headers: forged })).body.notes.length, 0);
  const patch = (path, body) => call(env, path, { method: "PATCH", headers: admin, body });
  assert.equal((await patch("/api/users/longlong/permissions",
    { key: "notesCreate", enabled: false })).status, 200);
  assert.equal((await patch("/api/users/longlong", { enabled: false })).status, 200);
  assert.equal((await call(env, "/api/notes", { headers: member })).body.notes.length, 0);
  assert.equal((await post(env, "/api/logout", admin)).status, 200);
  assert.equal((await call(env, "/api/session", { headers: admin })).body.authenticated, false);
});

test("PostgreSQL private dates use the real session and versioned settings", async t => {
  const env = await environment(t);
  const headers = await signIn(env, "owner@example.test");
  await post(env, "/api/session/claim-admin", headers);
  const path = "/api/room/dates";
  const input = { action: "add", name: "Our next trip", kind: "trip",
    repeat: "once", date: "2027-01-01", revision: null };
  const put = body => call(env, path, { method: "PUT", headers, body });
  const saved = await put(input);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.dates.items[0].name, input.name);
  assert.equal((await call(env, path)).status, 401);
  assert.equal((await put(input)).status, 409);
  assert.equal((await call(env, "/api/anniversary")).status, 404);
  const updated = await put({ action: "remove", id: saved.body.dates.items[0].id,
    revision: saved.body.dates.revision });
  assert.deepEqual(updated.body.dates.items, []);
});

test("PostgreSQL migration and mutations preserve anniversary data", async t => {
  const env = await environment(t);
  const headers = await signIn(env, "owner@example.test");
  await post(env, "/api/session/claim-admin", headers);
  const old = { name: "Original anniversary", month: 11, day: 22 };
  await env.query("INSERT INTO access_settings VALUES ($1,$2,$3,$4,$5)",
    ["anniversary", JSON.stringify(old), "old-rev", "admin", 1000]);
  const sql = await readFile(new URL("migrate-dates.sql", import.meta.url), "utf8");
  await env.query(sql);
  const path = "/api/room/dates";
  const read = async () => (await call(env, path, { headers })).body.dates;
  const { items: [item], revision } = await read();
  assert.deepEqual(item, { ...old, id: "legacy-anniversary", kind: "anniversary",
    repeat: "annual" });
  const put = body => call(env, path, { method: "PUT", headers, body });
  assert.equal((await put({ action: "remove", id: item.id, revision })).status, 409);
  const edit = await put({ ...item, action: "edit", name: "Updated", revision });
  assert.equal(edit.status, 200);
  await env.query(sql);
  assert.deepEqual((await read()).items, edit.body.dates.items);
  const saved = await env.query("SELECT value_json FROM access_settings WHERE key=$1",
    ["anniversary"]);
  assert.deepEqual(JSON.parse(saved.rows[0].value_json), old);
});

test("login rejects cross-site submissions, expires tokens and limits guesses", async t => {
  const env = await environment(t);
  const body = { email: "owner@example.test", password: "test-password" };
  assert.equal((await call(env, "/api/login", { method: "POST", origin: null, body })).status, 403);
  const headers = await signIn(env, body.email);
  await env.DB.prepare("UPDATE login_sessions SET expires_at=0").run();
  assert.equal((await call(env, "/api/session", { headers })).body.authenticated, false);
  body.password = "wrong";
  assert.equal((await post(env, "/api/login", {}, body)).status, 401);
  await env.DB.prepare("UPDATE access_rate_limits SET failures=10 WHERE key LIKE 'login:%-id'")
    .run();
  assert.equal((await post(env, "/api/login", {}, body)).status, 429);
});

test("D1 import preserves bindings and reset revokes old sessions", async t => {
  const env = await environment(t);
  const source = fixture();
  const { id: owner, email } = people.admin;
  await claim(source);
  const saved = await write(source, { assets: [{ path: "photos/together.png", field: "p" }],
    files: { p: png() } }, "admin");
  assert.equal(saved.status, 201);
  await env.query("DELETE FROM login_accounts");
  await importJournal(source.DB.database, env);
  await assert.rejects(importJournal(source.DB.database, env));
  await assert.rejects(provision(env.DB, "create", email));
  await assert.rejects(provision(env.DB, "link", email, "unverified"));
  const first = await provision(env.DB, "link", email, owner);
  const headers = await signIn(env, email, first);
  assert.equal((await call(env, "/api/session", { headers })).body.canAdmin, true);
  const notes = await call(env, "/api/notes", { headers });
  assert.equal(notes.body.notes[0].revision, saved.body.note.revision);
  assert.equal(notes.body.notes[0].assets[0].id, saved.body.note.assets[0].id);
  assert.equal((await call(env, "/api/notes")).body.notes.length, 0);
  const second = await provision(env.DB, "reset", email);
  assert.equal((await call(env, "/api/session", { headers })).body.authenticated, false);
  assert.equal((await post(env, "/api/login", {}, { email, password: first })).status, 401);
  await signIn(env, email, second);
  source.DB.database.close();
});

test("COS adapter uses the role token and preserves private image bytes", async t => {
  const config = { COS_BUCKET: "private-123", COS_REGION: "ap-guangzhou" };
  const headers = new Headers({ "x-scf-secret-id": "fixture", "x-scf-secret-key": "fixture",
    "x-scf-session-token": "short-lived" });
  const objects = new Map();
  t.mock.method(COS.prototype, "putObject", async function (input) {
    assert.equal(this.options.SecurityToken, "short-lived");
    assert.equal(input.Bucket, config.COS_BUCKET);
    assert.equal(input.Region, config.COS_REGION);
    assert.equal(input.ContentType, "image/png");
    assert.equal(input.ACL, undefined);
    objects.set(input.Key, input.Body);
  });
  t.mock.method(COS.prototype, "getObject", async ({ Key }) => {
    if (!objects.has(Key)) throw Object.assign(new Error(), { statusCode: 404 });
    return { Body: objects.get(Key) };
  });
  t.mock.method(COS.prototype, "deleteObject", async ({ Key }) => objects.delete(Key));
  const store = bucket(headers, config);
  const key = "notes/one/photo";
  const bytes = new Uint8Array([0, 255, 64]);
  const metadata = { httpMetadata: { contentType: "image/png" } };
  await store.put(key, bytes, metadata);
  assert.deepEqual((await store.get(key)).body, Buffer.from(bytes));
  await store.delete(key);
  assert.equal(await store.get(key), null);
  await assert.rejects(bucket(new Headers(), config).get(key));
});

test("PostgreSQL supports photo derivative migration, guarded reads and cleanup", async t => {
  const env = await environment(t);
  const headers = await signIn(env, "owner@example.test");
  await post(env, "/api/session/claim-admin", headers);
  const migration = await readFile(new URL("migrate-thumbnails.sql", import.meta.url), "utf8");
  for (const sql of migration.trim().split(";").filter(text => text.trim())) {
    await env.query(sql);
  }
  const original = await readFile(new URL("../artwork/entrance-cinematic.png", import.meta.url));
  const preview = await readFile(new URL("../demo/assets/pet-photo.webp", import.meta.url));
  const form = noteForm({ assets: [{ path: "photos/together.png", field: "p", thumbField: "t" }],
    files: { p: new Blob([original], { type: "image/png" }),
      t: new Blob([preview], { type: "image/webp" }) } });
  const saved = await call(env, "/api/notes/draft:thumb", { method: "PUT", body: form, headers });
  assert.equal(saved.status, 201);
  const photo = saved.body.note.assets[0];
  assert.equal(photo.thumbnailSize, preview.length);
  const read = await call(env, "/api/notes", { headers });
  assert.equal(read.body.notes[0].assets[0].thumbnail, photo.thumbnail);
  const removed = await call(env, "/api/notes/draft:thumb", { method: "DELETE", headers,
    body: { revision: saved.body.note.revision } });
  assert.equal(removed.status, 200);
  assert.equal(env.objects.size, 0);
});

test("PostgreSQL daily answers keep the pair private and reveal only mutual replies", async t => {
  const env = await environment(t);
  const original = fixture();
  env.resolveIdentity = original.resolveIdentity;
  t.after(() => original.DB.database.close());
  await claim(env);
  const { member } = await import("../tests/access-fixtures.mjs");
  await member(env, "longlong");
  await member(env, "jingjing");
  const path = "/api/room/answers";
  const read = async user => (await call(env, path, { user })).body.answer;
  const writeAnswer = (user, base, text) => call(env, path, {
    user, method: "PUT", body: { action: "set", day: base.day, offset: base.offset,
      revision: base.revision, pairVersion: base.pairVersion, text }
  });
  const first = await read("longlong");
  assert.equal((await writeAnswer("longlong", first, "First reply")).status, 200);
  const second = await read("jingjing");
  assert.equal(second.other, null);
  assert.equal(second.partnerAnswered, true);
  const saved = await writeAnswer("jingjing", second, "Second reply");
  assert.equal(saved.status, 200);
  assert.equal(saved.body.answer.other, "First reply");
  const history = await call(env, path + "/history", { user: "longlong" });
  assert.equal(history.status, 200);
  assert.equal(history.body.history[0].other, "Second reply");
  assert.equal((await call(env, path, { user: "admin" })).status, 403);
});

test("PostgreSQL read receipts and replies preserve original sender identity", async t => {
  const env = await environment(t);
  const original = fixture();
  env.resolveIdentity = original.resolveIdentity;
  t.after(() => original.DB.database.close());
  await claim(env);
  const { member } = await import("../tests/access-fixtures.mjs");
  await member(env, "longlong");
  await member(env, "jingjing");
  const path = "/api/room/letters";
  const first = await call(env, path, { user: "longlong", method: "POST",
    body: { title: "Hello", message: "Private letter" } });
  assert.equal(first.status, 201);
  const letter = first.body.letter;
  const read = await call(env, path + "/" + letter.id, { user: "jingjing", method: "PATCH",
    body: { action: "read", revision: letter.revision } });
  assert.equal(read.status, 200);
  const sent = await call(env, path, { user: "longlong" });
  assert.equal(sent.body.letters[0].direction, "sent");
  assert.equal(sent.body.letters[0].readAt, read.body.letter.readAt);
  assert.equal(sent.body.letters[0].updatedAt, letter.updatedAt);
  const reply = await call(env, path, { user: "jingjing", method: "POST",
    body: { title: "Re: Hello", message: "Reply", replyTo: letter.id } });
  assert.equal(reply.status, 201);
  assert.equal(reply.body.letter.replyTo, letter.id);
  const removed = await call(env, path + "/" + letter.id, { user: "longlong", method: "DELETE",
    body: { revision: read.body.letter.revision } });
  assert.equal(removed.status, 200);
});

function miniCall(env, path, { method = "GET", token, body, headers = {} } = {}) {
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

async function miniLogin(env, email) {
  const response = await miniCall(env, "/login", { method: "POST",
    body: { email, password: "test-password" } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Set-Cookie"), null);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const { token, expiresAt } = await response.json();
  assert.match(token, /^[\w-]{43}$/);
  assert.ok(expiresAt > Date.now());
  return token;
}

test("native sessions isolate cookie credentials while syncing the same private notes", async t => {
  const env = await environment(t);
  const web = await signIn(env, "owner@example.test");
  await post(env, "/api/session/claim-admin", web);
  const webToken = web.cookie.split("=")[1];
  assert.equal((await miniCall(env, "/session", { token: webToken })).status, 401);
  assert.equal((await miniCall(env, "/session", { headers: web })).status, 403);
  const token = await miniLogin(env, "owner@example.test");
  const guest = await miniLogin(env, "member@example.test");
  const webWithNative = { cookie: "__Host-xichuang=" + token };
  assert.equal((await call(env, "/api/session", { headers: webWithNative })).body.authenticated,
    false);
  const note = await miniCall(env, "/notes/mini-note", { method: "PUT", token, body: noteForm() });
  assert.equal(note.status, 201);
  const saved = (await note.json()).note;
  assert.equal(saved.published, false);
  const webNotes = (await call(env, "/api/notes", { headers: web })).body.notes;
  assert.equal(webNotes[0].revision, saved.revision);
  assert.deepEqual((await (await miniCall(env, "/notes", { token: guest })).json()).notes, []);
  assert.equal((await miniCall(env, "/notes/mini-note",
    { method: "PUT", token, body: noteForm() })).status, 409);
  assert.equal((await miniCall(env, "/users", { token })).status, 404);
  assert.equal((await miniCall(env, "/logout", { method: "POST", token })).status, 200);
  assert.equal((await miniCall(env, "/notes", { token })).status, 401);
  assert.equal((await call(env, "/api/session", { headers: web })).body.authenticated, true);
});
