import test from "node:test";
import assert from "node:assert/strict";
import { permissionsFromMask } from "../demo/permissions.js";
import { call, claim, fixture, invite, member, people, write } from "./access-fixtures.mjs";

test("anonymous and signed-in strangers default to read-only guests", async () => {
  const env = fixture();
  const anonymous = await call(env, "/api/session");
  assert.equal(anonymous.status, 200);
  assert.deepEqual(anonymous.body,
    { authenticated: false, user: null, canWrite: false, canAdmin: false, canClaimAdmin: false,
      canReadPrivate: false, permissions: permissionsFromMask(0) });
  const visitor = await call(env, "/api/session", { user: "stranger" });
  assert.equal(visitor.body.user.role, "guest");
  assert.equal(visitor.body.canWrite, false);
  assert.equal(visitor.body.canClaimAdmin, false);
});

test("GET session never claims admin; only verified owner may claim once", async () => {
  const env = fixture();
  const before = await call(env, "/api/session", { user: "admin" });
  assert.equal(before.body.canClaimAdmin, true);
  assert.equal((await env.DB.prepare("SELECT * FROM access_users").all()).results.length, 0);
  const stranger = await call(env, "/api/session/claim-admin",
    { user: "stranger", method: "POST", body: { role: "admin" } });
  assert.equal(stranger.status, 403);
  assert.equal((await claim(env)).body.user.role, "admin");
  const impostor = { id: "other-same-email", email: people.admin.email };
  const second = await call(env, "/api/session/claim-admin",
    { user: impostor, method: "POST", body: {} });
  assert.equal(second.status, 409);
  assert.equal((await call(env, "/api/session", { user: impostor })).body.canWrite, false);
});

test("anonymous write APIs reject and forged role claims never authorize a visitor", async () => {
  const env = fixture();
  await claim(env);
  const routes = [["/api/notes/draft:one", "DELETE"], ["/api/anniversary", "PUT"],
    ["/api/users/longlong/invite", "POST"], ["/api/users/longlong", "PATCH"]];
  for (const [path, method] of routes) {
    assert.equal((await call(env, path, { method, body: {} })).status, 401);
    const result = await call(env, path, { user: "stranger", method,
      headers: { "X-Role": "admin" }, body: { role: "admin", enabled: true } });
    assert.equal(result.status, 403);
  }
  assert.equal((await write(env, { role: "admin" }, "stranger")).status, 403);
});

test("cross-origin, absent-origin, and foreign fetch metadata block state changes", async () => {
  const env = fixture();
  await claim(env);
  for (const origin of [null, "https://attacker.example.test", "null"]) {
    const result = await call(env, "/api/users/longlong/invite",
      { user: "admin", method: "POST", body: {}, origin });
    assert.equal(result.status, 403);
  }
  const result = await call(env, "/api/users/longlong/invite", { user: "admin", method: "POST",
    body: {}, headers: { "Sec-Fetch-Site": "cross-site" } });
  assert.equal(result.status, 403);
  assert.equal((await env.DB.prepare("SELECT * FROM access_invites").all()).results.length, 0);
});

test("only three slots exist and admin cannot be disabled or removed", async () => {
  const env = fixture();
  await claim(env);
  const users = await call(env, "/api/users", { user: "admin" });
  assert.deepEqual(users.body.users.map(item => item.slot), ["admin", "longlong", "jingjing"]);
  for (const slot of ["admin", "fourth", "owner"]) {
    for (const method of ["PATCH", "DELETE"]) {
      const result = await call(env, "/api/users/" + slot,
        { user: "admin", method, body: { enabled: false } });
      assert.equal(result.status, 400);
    }
    assert.equal((await call(env, "/api/users/" + slot + "/invite",
      { user: "admin", method: "POST", body: {} })).status, 400);
  }
  assert.equal((await call(env, "/api/session", { user: "admin" })).body.canAdmin, true);
});

test("one-time invitations bind authenticated identities and store only token hashes", async () => {
  const env = fixture();
  await claim(env);
  const token = await invite(env, "longlong");
  const row = await env.DB.prepare("SELECT * FROM access_invites").first();
  assert.equal(row.token_hash.length, 64);
  assert.notEqual(row.token_hash, token);
  assert.equal((await call(env, "/api/invites/accept",
    { method: "POST", body: { token } })).status, 401);
  const accepted = await call(env, "/api/invites/accept",
    { user: "longlong", method: "POST", body: { token, role: "admin" } });
  assert.equal(accepted.body.user.slot, "longlong");
  assert.equal(accepted.body.user.role, "member");
  assert.equal(accepted.body.canAdmin, false);
  assert.equal((await call(env, "/api/invites/accept",
    { user: "stranger", method: "POST", body: { token } })).status, 400);
});

test("expired and replaced invites fail, while the new invite works", async () => {
  const env = fixture();
  await claim(env);
  const stale = await invite(env, "longlong");
  const valid = await invite(env, "longlong");
  const old = await call(env, "/api/invites/accept",
    { user: "longlong", method: "POST", body: { token: stale } });
  assert.equal(old.status, 400);
  env.DB.database.exec("UPDATE access_invites SET expires_at=0");
  assert.equal((await call(env, "/api/invites/accept",
    { user: "longlong", method: "POST", body: { token: valid } })).status, 400);
  assert.equal((await member(env, "longlong")).body.canWrite, true);
});

test("an identity cannot occupy both member slots or turn member into administrator", async () => {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  const second = await invite(env, "jingjing");
  assert.equal((await call(env, "/api/invites/accept",
    { user: "longlong", method: "POST", body: { token: second } })).status, 409);
  assert.equal((await call(env, "/api/users", { user: "longlong" })).status, 403);
  assert.equal((await call(env, "/api/users/jingjing/invite",
    { user: "longlong", method: "POST", body: {} })).status, 403);
});

test("disabling and revoking a member takes effect on the next request", async () => {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  const edit = { user: "admin", method: "PATCH", body: { enabled: false } };
  assert.equal((await call(env, "/api/users/longlong", edit)).status, 200);
  assert.equal((await call(env, "/api/session", { user: "longlong" })).body.canWrite, false);
  assert.equal((await write(env)).status, 403);
  assert.equal((await call(env, "/api/users/longlong",
    { ...edit, body: { enabled: true } })).status, 200);
  assert.equal((await write(env)).status, 201);
  await call(env, "/api/users/longlong", { user: "admin", method: "DELETE", body: {} });
  const current = await call(env, "/api/session", { user: "longlong" });
  assert.equal(current.body.user.role, "guest");
  assert.equal(current.body.user.slot, null);
});

test("invitation guessing is limited without affecting legitimate other users", async () => {
  const env = fixture();
  await claim(env);
  for (let i = 0; i < 10; i++) {
    assert.equal((await call(env, "/api/invites/accept",
      { user: "stranger", method: "POST", body: { token: "x".repeat(43) } })).status, 400);
  }
  assert.equal((await call(env, "/api/invites/accept",
    { user: "stranger", method: "POST", body: { token: "x".repeat(43) } })).status, 429);
  assert.equal((await member(env, "longlong")).body.canWrite, true);
});

test("concurrent attempts cannot redeem the same invitation twice", async () => {
  const env = fixture();
  await claim(env);
  const token = await invite(env, "longlong");
  const results = await Promise.all(["longlong", "stranger"].map(user =>
    call(env, "/api/invites/accept", { user, method: "POST", body: { token } })));
  assert.deepEqual(results.map(result => result.status).sort(), [200, 400]);
  const rows = await env.DB.prepare("SELECT * FROM access_users WHERE slot='longlong'").all();
  assert.equal(rows.results.length, 1);
  const winner = results.find(result => result.status === 200);
  assert.equal(rows.results[0].subject, winner.body.user.id);
});

test("bound slots require explicit revocation before a replacement invitation", async () => {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  const replaced = await call(env, "/api/users/longlong/invite",
    { user: "admin", method: "POST", body: {} });
  assert.equal(replaced.status, 409);
  assert.equal((await env.DB.prepare("SELECT * FROM access_invites").all()).results.length, 0);
  await call(env, "/api/users/longlong", { user: "admin", method: "DELETE", body: {} });
  const token = await invite(env, "longlong");
  const accepted = await call(env, "/api/invites/accept",
    { user: "stranger", method: "POST", body: { token } });
  assert.equal(accepted.body.user.slot, "longlong");
  assert.equal((await call(env, "/api/session", { user: "longlong" })).body.canWrite, false);
});

test("disabling a member atomically removes any pending invitation for that slot", async () => {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  await env.DB.prepare("INSERT INTO access_invites VALUES (?,?,?,?)")
    .bind("longlong", "legacy-hash", Date.now() + 60000, people.admin.id).run();
  await call(env, "/api/users/longlong",
    { user: "admin", method: "PATCH", body: { enabled: false } });
  assert.equal((await env.DB.prepare("SELECT * FROM access_invites").all()).results.length, 0);
  assert.equal((await call(env, "/api/users/longlong/invite",
    { user: "admin", method: "POST", body: {} })).status, 409);
});
