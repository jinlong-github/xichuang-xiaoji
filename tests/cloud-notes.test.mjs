import assert from "node:assert/strict";
import test from "node:test";
import { permissionsFromMask } from "../demo/permissions.js";

globalThis.location = { protocol: "https:", origin: "https://memory.test" };
const { refreshAccess, canReadPrivate } = await import("../demo/access.js");
const { cloudNoteAction, loadCloudNotes, downloadNoteAssets } =
  await import("../demo/cloud-notes.js");
const { createMarkdown } = await import("../demo/markdown.js");

function response(value) {
  return Response.json(value);
}

function session(member, mask = 63) {
  return member ? {
    authenticated: true, user: { id: "member-id", slot: "longlong", role: "member" },
    canWrite: mask !== 0, canReadPrivate: true,
    permissions: permissionsFromMask(mask), canAdmin: false
  } : { authenticated: false, user: null, canWrite: false, canAdmin: false,
    canReadPrivate: false, permissions: permissionsFromMask(0) };
}

function note() {
  return { id: "draft:example", path: "memory.md", assets: [], published: false,
    revision: "local-version", source: createMarkdown({
      title: "灯下", date: "2026-11-28", body: "一起回家。"
    }) };
}

test("guest adapter reads only server results and rejects local write attempts", async t => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async path => {
    requests.push(path);
    return response(path === "/api/session" ? session(false) : { notes: [] });
  });
  await refreshAccess();
  assert.deepEqual(await loadCloudNotes(), []);
  await assert.rejects(cloudNoteAction("put", note()), /无权/);
  await assert.rejects(cloudNoteAction("delete", "draft:x", "v1"), /无权/);
  assert.deepEqual(requests, ["/api/session", "/api/notes"]);
});

test("cloud saves keep private default and use server revisions", async t => {
  const value = note();
  const blob = new Blob(["jpeg"], { type: "image/jpeg" });
  value.assets = [{ path: "photos/picture.jpg", blob }];
  let received;
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/api/session") return response(session(true));
    received = JSON.parse(options.body.get("note"));
    assert.equal(options.headers.has("Content-Type"), false);
    assert.equal(options.body.get("file0").type, "image/jpeg");
    return response({ note: { ...value, revision: "server-version", assets: [
      { id: "asset-id", path: "photos/picture.jpg", url: "/api/photos/asset-id" }
    ] } });
  });
  await refreshAccess();
  await cloudNoteAction("put", value, "base-version");
  assert.equal(received.revision, "base-version");
  assert.equal(received.published, false);
  assert.deepEqual(received.assets, [{ path: "photos/picture.jpg", field: "file0" }]);
  assert.equal(value.revision, "server-version");
  assert.equal(value.assets[0].id, "asset-id");
  assert.equal(await value.assets[0].blob.text(), "jpeg");
});

test("existing photo is referenced by id and failure preserves the unsaved note", async t => {
  const value = note();
  value.assets = [{ id: "owned-photo", path: "photos/picture.jpg",
    url: "/api/photos/owned-photo" }];
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/api/session") return response(session(true));
    const payload = JSON.parse(options.body.get("note"));
    assert.deepEqual(payload.assets, [{ id: "owned-photo", path: "photos/picture.jpg" }]);
    assert.equal(options.body.has("file0"), false);
    return Response.json({ error: "小记已更新" }, { status: 409 });
  });
  await refreshAccess();
  await assert.rejects(cloudNoteAction("put", value, "base"), /已更新/);
  assert.equal(value.revision, "local-version");
  assert.equal(value.assets[0].id, "owned-photo");
});

test("members with every switch off can read private notes and export their photos", async t => {
  const value = note();
  value.assets = [{ id: "photo", path: "photos/photo.jpg", url: "/api/photos/photo" }];
  const requests = [];
  t.mock.method(globalThis, "fetch", async path => {
    requests.push(path);
    if (path === "/api/session") return response(session(true, 0));
    if (path === "/api/notes") return response({ notes: [value] });
    return new Response("saved-photo", { headers: { "Content-Type": "image/jpeg" } });
  });
  await refreshAccess();
  assert.equal(canReadPrivate(), true);
  const [loaded] = await loadCloudNotes();
  assert.equal(loaded.published, false);
  const exported = await downloadNoteAssets(loaded);
  assert.equal(await exported.assets[0].blob.text(), "saved-photo");
  await assert.rejects(cloudNoteAction("put", note()), /新增小记/);
  await assert.rejects(cloudNoteAction("delete", loaded, loaded.revision), /删除小记/);
  assert.deepEqual(requests, ["/api/session", "/api/notes", "/api/photos/photo"]);
});

test("edit-only permission sends unchanged photos by id without photo management", async t => {
  const previous = note();
  previous.assets = [{ id: "owned-photo", path: "photos/picture.jpg" }];
  const value = { ...previous, source: previous.source + "\n想起了那天的风。" };
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/api/session") return response(session(true, 2));
    const payload = JSON.parse(options.body.get("note"));
    assert.deepEqual(payload.assets, [{ id: "owned-photo", path: "photos/picture.jpg" }]);
    assert.equal(options.body.has("file0"), false);
    return response({ note: { ...value, revision: "server-edited" } });
  });
  await refreshAccess();
  await cloudNoteAction("put", value, previous.revision, previous);
  assert.equal(value.revision, "server-edited");
  assert.match(value.source, /那天的风/);
  const published = { ...value, published: true };
  await assert.rejects(cloudNoteAction("put", published, value.revision, value), /公开与撤回/);
});

test("a private response from the previous identity cannot refill the collection", async t => {
  let member = true, release;
  t.mock.method(globalThis, "fetch", path => {
    if (path === "/api/session") return Promise.resolve(response(session(member)));
    return new Promise(resolve => { release = resolve; });
  });
  await refreshAccess();
  const loading = loadCloudNotes();
  member = false;
  await refreshAccess();
  release(response({ notes: [note()] }));
  await assert.rejects(loading, /账户权限已改变/);
});

test("a save completing after identity loss cannot replace the local draft", async t => {
  let member = true, release;
  const value = note();
  t.mock.method(globalThis, "fetch", path => {
    if (path === "/api/session") return Promise.resolve(response(session(member)));
    return new Promise(resolve => { release = resolve; });
  });
  await refreshAccess();
  const saving = cloudNoteAction("put", value);
  member = false;
  await refreshAccess();
  release(response({ note: { ...value, revision: "stale-result" } }));
  await assert.rejects(saving, /无权/);
  assert.equal(value.revision, "local-version");
});

test("concurrent list reads share a request but not mutable records", async t => {
  let reads = 0, release;
  t.mock.method(globalThis, "fetch", path => {
    if (path === "/api/session") return Promise.resolve(response(session(true)));
    reads++;
    return new Promise(resolve => { release = resolve; });
  });
  await refreshAccess();
  const loading = [loadCloudNotes(), loadCloudNotes(), loadCloudNotes()];
  assert.equal(reads, 1);
  await refreshAccess();
  release(response({ notes: [note()] }));
  const [one, two, three] = await Promise.all(loading);
  one[0].assets.push({ id: "local" });
  assert.deepEqual(two[0].assets, []);
  assert.deepEqual(three[0].assets, []);
  const fresh = loadCloudNotes();
  assert.equal(reads, 2);
  release(response({ notes: [] }));
  assert.deepEqual(await fresh, []);
});

test("note mutations invalidate earlier in-flight reads", async t => {
  const pending = [];
  t.mock.method(globalThis, "fetch", (path, options) => {
    if (path === "/api/session") return Promise.resolve(response(session(true)));
    if (options.method === "DELETE") return Promise.resolve(response({ deleted: "draft:example" }));
    return new Promise(resolve => pending.push(resolve));
  });
  await refreshAccess();
  const old = loadCloudNotes();
  const rejected = assert.rejects(old, /账户权限已改变/);
  await cloudNoteAction("delete", note(), "local-version");
  const next = loadCloudNotes();
  assert.equal(pending.length, 2);
  pending[0](response({ notes: [note()] }));
  pending[1](response({ notes: [] }));
  await rejected;
  assert.deepEqual(await next, []);
});

test("old reads cannot refill data after an account leaves and returns", async t => {
  let member = true, release;
  t.mock.method(globalThis, "fetch", path => path === "/api/session" ?
    Promise.resolve(response(session(member))) : new Promise(resolve => { release = resolve; }));
  await refreshAccess();
  const old = loadCloudNotes();
  const rejected = assert.rejects(old, /账户权限已改变/);
  member = false;
  await refreshAccess();
  member = true;
  await refreshAccess();
  release(response({ notes: [note()] }));
  await rejected;
});

test("cloud page traversal coalesces readers and detects invalid repeated cursors", async t => {
  let reads = 0, repeated = false;
  t.mock.method(globalThis, "fetch", async path => {
    if (path === "/api/session") return response(session(true));
    reads++;
    if (path === "/api/notes") return response({ notes: [note()], nextCursor: "next" });
    assert.equal(path, "/api/notes?cursor=next");
    return response({ notes: [{ ...note(), id: "draft:second" }],
      nextCursor: repeated ? "next" : null });
  });
  await refreshAccess();
  const [a, b] = await Promise.all([loadCloudNotes(), loadCloudNotes()]);
  assert.equal(reads, 2);
  assert.deepEqual(a.map(item => item.id), ["draft:example", "draft:second"]);
  assert.deepEqual(a, b);
  repeated = true;
  await assert.rejects(loadCloudNotes(), /分页响应无效/);
});
