import assert from "node:assert/strict";
import test from "node:test";

globalThis.location = { protocol: "https:", origin: "https://memory.test" };
const { refreshAccess } = await import("../demo/access.js");
const { cloudNoteAction, loadCloudNotes } = await import("../demo/cloud-notes.js");
const { createMarkdown } = await import("../demo/markdown.js");

function response(value) {
  return Response.json(value);
}

function session(member) {
  return member ? {
    authenticated: true, user: { id: "member-id", slot: "longlong", role: "member" },
    canWrite: true, canAdmin: false
  } : { authenticated: false, user: null, canWrite: false, canAdmin: false };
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
  await assert.rejects(cloudNoteAction("put", note()), /没有修改权限/);
  await assert.rejects(cloudNoteAction("delete", "draft:x", "v1"), /没有修改权限/);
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
