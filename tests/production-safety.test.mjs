import test from "node:test";
import assert from "node:assert/strict";
import { fixture, claim, member, call, png, write } from "./access-fixtures.mjs";

const attachment = { path: "photos/together.png", field: "p" };
const maintenance = "/api/maintenance/photos";

async function setup() {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  await member(env, "jingjing");
  const result = await write(env, { assets: [attachment], files: { p: png() } });
  return { env, note: result.body.note };
}

test("anonymous, unbound and disabled identities can only read public entries", async () => {
  const { env, note } = await setup();
  await write(env, { published: true }, "jingjing", "draft:public");
  env.DB.database.exec("UPDATE access_users SET enabled=0 WHERE slot='longlong'");
  for (const user of [undefined, "stranger", "longlong"]) {
    const { body } = await call(env, "/api/notes", { user });
    assert.deepEqual(body.notes.map(n => n.id), ["draft:public"]);
    assert.equal((await call(env, note.assets[0].url, { user })).status, 404);
    assert.ok([401, 403].includes((await write(env, {}, user || null)).status));
    const options = { user, method: "POST", body: {} };
    assert.ok([401, 403].includes((await call(env, maintenance, options)).status));
    assert.equal((await call(env, "/api/register", options)).status, 404);
  }
});

test("deletion retries survive storage outages without exposing deleted images", async () => {
  const { env, note } = await setup();
  const remove = env.BUCKET.delete;
  env.BUCKET.delete = async () => { throw new Error("offline"); };
  const request = { user: "jingjing", method: "DELETE", body: { revision: note.revision } };
  assert.equal((await call(env, "/api/notes/draft:one", request)).status, 200);
  assert.equal(env.objects.size, 1);
  assert.equal((await call(env, note.assets[0].url, { user: "admin" })).status, 404);
  const options = { user: "admin", method: "POST", body: {} };
  assert.equal((await call(env, maintenance, options)).body.pending, 1);
  env.BUCKET.delete = remove;
  env.DB.database.exec("UPDATE access_settings SET updated_at=0 WHERE key LIKE 'maintenance:%'");
  const result = await call(env, maintenance, options);
  assert.deepEqual(result.body, { checked: 1, completed: 1, pending: 0 });
  assert.equal(env.objects.size, 0);
});

test("stale replacements never queue current photographs for deletion", async () => {
  const { env } = await setup();
  assert.equal((await write(env, { revision: "stale" })).status, 409);
  const result = await call(env, maintenance, { user: "admin", method: "POST", body: {} });
  assert.equal(result.body.checked, 0);
  assert.equal(env.objects.size, 1);
});

test("compact pages keep source and visible media without duplicate fields", async () => {
  const { env, note } = await setup();
  const headers = { "X-Journal-Format": "compact" };
  const result = await call(env, "/api/notes", { headers, user: "longlong" });
  const compact = result.body.notes[0];
  assert.equal(compact.source, note.source);
  assert.deepEqual(compact.assets, note.assets);
  assert.equal(compact.body, undefined);
  assert.equal(compact.title, undefined);
  assert.equal((await call(env, "/api/notes", { headers })).body.notes.length, 0);
});

test("draft cache only restores text to the same subject and slot within one day", async t => {
  const { saveDraft, draftFor, fillDraft } = await import("../demo/draft-cache.js");
  const memory = new Map();
  globalThis.sessionStorage = {
    getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value),
    removeItem: key => memory.delete(key)
  };
  t.after(() => { delete globalThis.sessionStorage; });
  const user = { id: "one", slot: "longlong" };
  const form = { elements: { source: { value: "text" }, published: { checked: true } } };
  const note = { id: "draft:1", path: "one.md" };
  assert.ok(saveDraft(user, form, note));
  const item = draftFor(user);
  assert.deepEqual(item.values, { source: "text" });
  fillDraft(form, item);
  assert.equal(form.elements.published.checked, false);
  assert.equal(draftFor({ ...user, id: "two" }), null);
  assert.equal(draftFor(user), null);
  saveDraft(user, form, note);
  assert.equal(draftFor({ ...user, slot: "jingjing" }), null);
  saveDraft(user, form, note);
  const tomorrow = Date.now() + 86400001;
  t.mock.method(Date, "now", () => tomorrow);
  assert.equal(draftFor(user), null);
});
