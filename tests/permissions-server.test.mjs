import test from "node:test";
import assert from "node:assert/strict";
import { permissionCatalog, permissionsFromMask } from "../demo/permissions.js";
import { handleApi } from "../server/router.js";
import { call, claim, fixture, invite, member, png, request, write } from "./access-fixtures.mjs";

const attachment = { path: "photos/together.png", field: "picture" };

async function authorized() {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  await member(env, "jingjing");
  return env;
}

async function userRow(env, slot = "longlong") {
  const result = await call(env, "/api/users", { user: "admin" });
  return result.body.users.find(user => user.slot === slot);
}

async function toggle(env, key, enabled, slot = "longlong") {
  const user = await userRow(env, slot);
  const result = await call(env, "/api/users/" + slot + "/permissions", {
    user: "admin", method: "PATCH", body: { key, enabled, revision: user.permissionRevision }
  });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.user.permissions[key], enabled);
  return result.body.user;
}

async function remove(env, note, user = "longlong") {
  return call(env, "/api/notes/" + encodeURIComponent(note.id),
    { user, method: "DELETE", body: { revision: note.revision } });
}

function revokeAtCommit(env, bit) {
  env.DB.beforeBatch = () => {
    env.DB.database.prepare("INSERT OR REPLACE INTO access_permissions " +
      "(slot,mask,revision,updated_by,updated_at) VALUES (?,?,?,?,?)")
      .run("longlong", 63 & ~bit, "revoked-before-commit", "admin-test", Date.now());
  };
}

test("permission defaults preserve members, keep guests denied and admin protected", async () => {
  const env = await authorized();
  for (const user of ["admin", "longlong", "jingjing"]) {
    const value = (await call(env, "/api/session", { user })).body;
    assert.deepEqual(value.permissions, permissionsFromMask(63));
    assert.equal(value.canReadPrivate, true);
  }
  for (const user of [undefined, "stranger"]) {
    const value = (await call(env, "/api/session", { user })).body;
    assert.deepEqual(value.permissions, permissionsFromMask(0));
    assert.equal(value.canReadPrivate, false);
  }
  for (const slot of ["admin", "fourth-user"]) {
    const result = await call(env, "/api/users/" + slot + "/permissions", {
      user: "admin", method: "PATCH", body: { key: "notesCreate", enabled: false, revision: null }
    });
    assert.equal(result.status, 400);
  }
  assert.equal((await call(env, "/api/session", { user: "admin" })).body.canAdmin, true);
});

test("only admin can configure validated permission keys using same-origin requests", async () => {
  const env = await authorized();
  const path = "/api/users/longlong/permissions";
  const body = { key: "notesCreate", enabled: false, revision: null };
  for (const user of [undefined, "stranger", "longlong", "jingjing"]) {
    const result = await call(env, path, { user, method: "PATCH", body });
    assert.equal(result.status, user ? 403 : 401);
  }
  for (const invalid of [{ ...body, key: "canAdmin" }, { ...body, enabled: "false" },
    { ...body, key: "__proto__" }, { ...body, revision: {} }]) {
    assert.equal((await call(env, path,
      { user: "admin", method: "PATCH", body: invalid })).status, 400);
  }
  assert.equal((await call(env, path, { user: "admin", method: "PATCH", body,
    origin: "https://elsewhere.test" })).status, 403);
  assert.equal((await userRow(env)).permissionRevision, null);
});

test("unbound seats retain configured permissions across account replacement", async () => {
  const env = fixture();
  await claim(env);
  const configured = await toggle(env, "notesDelete", false);
  assert.equal(configured.id, null);
  assert.notEqual(configured.permissionRevision, null);
  const accepted = await member(env, "longlong");
  assert.equal(accepted.body.permissions.notesDelete, false);
  await call(env, "/api/users/longlong", { user: "admin", method: "DELETE", body: {} });
  const token = await invite(env, "longlong");
  const replacement = await call(env, "/api/invites/accept", {
    user: "stranger", method: "POST", body: { token }
  });
  assert.equal(replacement.body.permissions.notesDelete, false);
  assert.equal((await userRow(env)).permissionRevision, configured.permissionRevision);
  assert.equal((await call(env, "/api/session", { user: "longlong" })).body.canReadPrivate, false);
});

test("permission revisions reject stale and competing updates without lost changes", async () => {
  const env = await authorized();
  const path = "/api/users/longlong/permissions";
  const results = await Promise.all(["notesCreate", "notesEdit"].map(key => call(env, path, {
    user: "admin", method: "PATCH", body: { key, enabled: false, revision: null }
  })));
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  const winner = results.find(result => result.status === 200).body.user;
  assert.equal(Object.values(winner.permissions).filter(value => !value).length, 1);
  const changed = await toggle(env, "notesDelete", false);
  const stale = await call(env, path, { user: "admin", method: "PATCH",
    body: { key: "notesDelete", enabled: true, revision: winner.permissionRevision } });
  assert.equal(stale.status, 409);
  assert.equal((await userRow(env)).permissionRevision, changed.permissionRevision);
  assert.equal((await userRow(env)).permissions.notesDelete, false);
});

test("create and edit switches are independent and cannot be forged in note bodies", async () => {
  const env = await authorized();
  const note = (await write(env)).body.note;
  await toggle(env, "notesCreate", false);
  assert.equal((await write(env, {}, "longlong", "draft:second")).status, 403);
  const edited = await write(env, { revision: note.revision });
  assert.equal(edited.status, 200);
  await toggle(env, "notesCreate", true);
  await toggle(env, "notesEdit", false);
  assert.equal((await write(env, { revision: edited.body.note.revision,
    permissions: { notesEdit: true } })).status, 403);
  assert.equal((await write(env, {}, "longlong", "draft:second")).status, 201);
  assert.equal((await remove(env, edited.body.note)).status, 200);
});

test("delete switch restoration takes effect on the next request", async () => {
  const env = await authorized();
  const note = (await write(env)).body.note;
  await toggle(env, "notesDelete", false);
  assert.equal((await remove(env, note)).status, 403);
  assert.equal((await call(env, "/api/notes", { user: "longlong" })).body.notes.length, 1);
  await toggle(env, "notesDelete", true);
  assert.equal((await remove(env, note)).status, 200);
});

test("photo permission protects uploads, replacements, removals and note deletion", async () => {
  const env = await authorized();
  const first = await write(env, { assets: [attachment], files: { picture: png() } });
  const note = first.body.note, asset = note.assets[0];
  await toggle(env, "photosManage", false);
  const upload = { assets: [attachment], files: { picture: png() } };
  assert.equal((await write(env, upload, "longlong", "draft:second")).status, 403);
  assert.equal((await write(env, { ...upload, revision: note.revision })).status, 403);
  assert.equal((await write(env, { revision: note.revision, assets: [] })).status, 403);
  assert.equal((await remove(env, note)).status, 403);
  const edited = await write(env, { revision: note.revision,
    assets: [{ id: asset.id, path: asset.path }] });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.note.assets[0].id, asset.id);
  assert.equal(env.objects.size, 1);
  assert.equal((await write(env, {}, "longlong", "draft:plain")).status, 201);
});

test("publish permission protects publication and every mutation of public notes", async () => {
  const env = await authorized();
  const published = (await write(env, { published: true })).body.note;
  await toggle(env, "notesPublish", false);
  assert.equal((await write(env, { published: true }, "longlong", "draft:public")).status, 403);
  const privateNote = (await write(env, {}, "longlong", "draft:private")).body.note;
  assert.equal((await write(env, { revision: privateNote.revision, published: true },
    "longlong", privateNote.id)).status, 403);
  for (const value of [true, false]) {
    const result = await write(env, { revision: published.revision, published: value });
    assert.equal(result.status, 403);
  }
  assert.equal((await remove(env, published)).status, 403);
  assert.equal((await remove(env, privateNote)).status, 200);
  assert.equal((await call(env, "/api/notes")).body.notes[0].revision, published.revision);
});

test("anniversary permission blocks date changes without disabling notes", async () => {
  const env = await authorized();
  const value = { name: "我们的纪念日", month: 11, day: 22,
    kind: "anniversary", repeat: "annual" };
  const path = "/api/room/dates";
  const saved = await call(env, path, { user: "longlong", method: "PUT",
    body: { ...value, action: "add", revision: null } });
  assert.equal(saved.status, 200);
  await toggle(env, "anniversaryManage", false);
  const { items: [item], revision } = saved.body.dates;
  assert.equal((await call(env, path, { user: "longlong", method: "PUT",
    body: { ...value, action: "edit", id: item.id, revision } })).status, 403);
  assert.equal((await write(env)).status, 201);
  const read = await call(env, path, { user: "longlong" });
  assert.deepEqual(read.body.dates.items, saved.body.dates.items);
});

test("all write switches off permit member reading until the member is disabled", async () => {
  const env = await authorized();
  const note = (await write(env, { assets: [attachment], files: { picture: png() } })).body.note;
  for (const permission of permissionCatalog) await toggle(env, permission.key, false);
  const session = (await call(env, "/api/session", { user: "longlong" })).body;
  assert.equal(session.user.role, "member");
  assert.equal(session.canWrite, false);
  assert.equal(session.canReadPrivate, true);
  assert.deepEqual(session.permissions, permissionsFromMask(0));
  assert.equal((await call(env, "/api/notes", { user: "longlong" })).body.notes.length, 1);
  const photo = () => handleApi(request(note.assets[0].url, { user: "longlong" }), env);
  assert.equal((await photo()).status, 200);
  assert.equal((await write(env, {}, "longlong", "draft:denied")).status, 403);
  assert.equal((await call(env, "/api/session", { user: "jingjing" })).body.canWrite, true);
  await call(env, "/api/users/longlong",
    { user: "admin", method: "PATCH", body: { enabled: false } });
  assert.equal((await call(env, "/api/session", { user: "longlong" })).body.canReadPrivate, false);
  assert.equal((await call(env, "/api/notes", { user: "longlong" })).body.notes.length, 0);
  assert.equal((await photo()).status, 404);
});

test("revoking create or photo rights while an upload commits denies it and cleans uploaded files",
  async () => {
    for (const bit of [1, 8]) {
      const env = await authorized();
      revokeAtCommit(env, bit);
      const result = await write(env, { assets: [attachment], files: { picture: png() } });
      assert.equal(result.status, 403);
      assert.equal((await call(env, "/api/notes", { user: "admin" })).body.notes.length, 0);
      assert.equal(env.objects.size, 0);
    }
  });

test("edit and publication permissions are checked again at the atomic commit", async () => {
  for (const bit of [2, 32]) {
    const env = await authorized();
    const note = (await write(env, { published: true })).body.note;
    revokeAtCommit(env, bit);
    const result = await write(env, { revision: note.revision, published: true });
    assert.equal(result.status, 403);
    assert.equal((await call(env, "/api/notes")).body.notes[0].revision, note.revision);
  }
});

test("delete checks its photo and publication dependencies again at commit", async () => {
  for (const bit of [4, 8, 32]) {
    const env = await authorized();
    const note = (await write(env,
      { published: true, assets: [attachment], files: { picture: png() } })).body.note;
    revokeAtCommit(env, bit);
    assert.equal((await remove(env, note)).status, 403);
    assert.equal((await call(env, "/api/notes")).body.notes[0].revision, note.revision);
    assert.equal(env.objects.size, 1);
    const audit = await env.DB.prepare("SELECT * FROM access_audit WHERE action='note.delete'")
      .all();
    assert.equal(audit.results.length, 0);
  }
});

test("anniversary revocation before commit rejects a previously authorized change", async () => {
  const env = await authorized();
  revokeAtCommit(env, 16);
  const path = "/api/room/dates";
  const result = await call(env, path, { user: "longlong", method: "PUT",
    body: { action: "add", kind: "anniversary", repeat: "annual", name: "相遇",
      month: 11, day: 22, revision: null } });
  assert.equal(result.status, 403);
  const read = await call(env, path, { user: "longlong" });
  assert.deepEqual(read.body.dates.items, []);
  assert.equal(read.body.dates.revision, null);
});
