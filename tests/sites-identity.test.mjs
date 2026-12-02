import test from "node:test";
import assert from "node:assert/strict";
import { resolveSitesIdentity } from "../sites/identity.js";
import { call, fixture, noteForm, people } from "./access-fixtures.mjs";

function headers(person) {
  return { "oai-authenticated-user-id": person.id,
    "oai-authenticated-user-email": person.email };
}

function environment(t, sites = true) {
  const env = fixture();
  if (sites) env.resolveIdentity = resolveSitesIdentity;
  t.after(() => env.DB.database.close());
  return env;
}

function as(person, options = {}) {
  return { ...options, headers: headers(person) };
}

test("Sites rejects missing, partial and oversized platform identities", () => {
  const valid = headers(people.admin);
  const cases = [{}, { "oai-authenticated-user-id": people.admin.id },
    { "oai-authenticated-user-email": people.admin.email },
    { ...valid, "oai-authenticated-user-id": "" },
    { ...valid, "oai-authenticated-user-email": "" },
    { ...valid, "oai-authenticated-user-id": "x".repeat(201) },
    { ...valid, "oai-authenticated-user-email": "x".repeat(321) }];
  for (const value of cases) {
    const request = new Request("https://couple.example.test/api/session", { headers: value });
    assert.equal(resolveSitesIdentity(request), null);
  }
});

test("Sites preserves the stable subject and normalizes the authenticated email", () => {
  const person = { id: "Subject-With-Case", email: "OWNER@EXAMPLE.TEST" };
  const request = new Request("https://couple.example.test", { headers: headers(person) });
  assert.deepEqual(resolveSitesIdentity(request), { ...person, email: "owner@example.test" });
});

test("platform headers do not authenticate another deployment's session resolver", async t => {
  const env = environment(t, false);
  const result = await call(env, "/api/session", as(people.admin));
  assert.equal(result.body.authenticated, false);
  assert.equal(result.body.canWrite, false);
  const claim = await call(env, "/api/session/claim-admin",
    as(people.admin, { method: "POST", body: {} }));
  assert.equal(claim.status, 401);
});

test("Sites identity grants no seat until the configured owner explicitly claims", async t => {
  const env = environment(t);
  const anonymous = await call(env, "/api/session");
  assert.equal(anonymous.body.authenticated, false);
  assert.equal((await call(env, "/api/users")).status, 401);
  const stranger = await call(env, "/api/session", as(people.stranger));
  assert.equal(stranger.body.authenticated, true);
  assert.equal(stranger.body.user.role, "guest");
  assert.equal(stranger.body.canWrite, false);
  const owner = await call(env, "/api/session", as(people.admin));
  assert.equal(owner.body.canClaimAdmin, true);
  assert.equal(owner.body.canAdmin, false);
  assert.equal((await env.DB.prepare("SELECT * FROM access_users").all()).results.length, 0);
  const claim = await call(env, "/api/session/claim-admin",
    as(people.admin, { method: "POST", body: {} }));
  assert.equal(claim.status, 200);
  assert.equal(claim.body.canAdmin, true);
});

test("Sites keeps existing admin ownership tied to the stable subject", async t => {
  const env = environment(t);
  await call(env, "/api/session/claim-admin", as(people.admin, { method: "POST", body: {} }));
  const sameSubject = { ...people.admin, email: "updated@example.test" };
  const existing = await call(env, "/api/session", as(sameSubject));
  assert.equal(existing.body.canAdmin, true);
  const sameEmail = { ...people.admin, id: "another-subject" };
  const visitor = await call(env, "/api/session", as(sameEmail));
  assert.equal(visitor.body.canAdmin, false);
  const claim = await call(env, "/api/session/claim-admin",
    as(sameEmail, { method: "POST", body: {} }));
  assert.equal(claim.status, 409);
});

test("Sites member invitations and disabling control private reads and writes", async t => {
  const env = environment(t);
  await call(env, "/api/session/claim-admin", as(people.admin, { method: "POST", body: {} }));
  const invitation = await call(env, "/api/users/longlong/invite",
    as(people.admin, { method: "POST", body: {} }));
  assert.equal(invitation.status, 200);
  const accepted = await call(env, "/api/invites/accept",
    as(people.longlong, { method: "POST", body: { token: invitation.body.token } }));
  assert.equal(accepted.body.user.slot, "longlong");
  assert.equal(accepted.body.canAdmin, false);
  const saved = await call(env, "/api/notes/draft:sites-memory",
    as(people.longlong, { method: "PUT", body: noteForm() }));
  assert.equal(saved.status, 201);
  const visible = await call(env, "/api/notes", as(people.longlong));
  assert.equal(visible.body.notes.length, 1);
  assert.equal((await call(env, "/api/notes")).body.notes.length, 0);
  const disabled = await call(env, "/api/users/longlong",
    as(people.admin, { method: "PATCH", body: { enabled: false } }));
  assert.equal(disabled.status, 200);
  const session = await call(env, "/api/session", as(people.longlong));
  assert.equal(session.body.canReadPrivate, false);
  assert.equal((await call(env, "/api/notes", as(people.longlong))).body.notes.length, 0);
  const rejected = await call(env, "/api/notes/draft:another",
    as(people.longlong, { method: "PUT", body: noteForm() }));
  assert.equal(rejected.status, 403);
});
