import test from "node:test";
import assert from "node:assert/strict";
import { handleApi } from "../server/router.js";
import { call, claim, fixture, member, noteForm, png, request, write } from "./access-fixtures.mjs";
import { previewNotes } from "../demo/preview-notes.js";

async function authorized() {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  await member(env, "jingjing");
  return env;
}

const attachment = { path: "photos/together.png", field: "picture" };

test("new notes are private and visitors cannot see their content", async () => {
  const env = await authorized();
  const privateNote = await write(env);
  assert.equal(privateNote.status, 201);
  assert.equal(privateNote.body.note.published, false);
  const guest = await call(env, "/api/notes");
  assert.deepEqual(guest.body.notes, []);
  assert.equal((await call(env, "/api/notes", { user: "stranger" })).body.notes.length, 0);
  assert.equal((await call(env, "/api/notes", { user: "jingjing" })).body.notes.length, 1);
  assert.equal((await call(env, "/api/notes", { user: "admin" })).body.notes.length, 1);
});

test("imported .markdown notes retain the client path and exact source when saved", async () => {
  const env = await authorized();
  const path = "旅行/2026-11-30-手记.markdown";
  const source = '\uFEFF---\r\ntitle: "旅行手记"\r\ndate: "2026-11-30"\r\n' +
    '---\r\n一起出发。\r\n';
  const created = await write(env,
    { path, source, published: false }, "longlong", "draft:imported");
  assert.equal(created.status, 201);
  assert.equal(created.body.note.path, path);
  assert.equal(created.body.note.source, source);
  assert.equal(created.body.note.fields, null);
  const saved = await call(env, "/api/notes", { user: "jingjing" });
  assert.equal(saved.body.notes[0].path, path);
  assert.equal(saved.body.notes[0].source, source);
  assert.equal((await call(env, "/api/notes")).body.notes.length, 0);
});

test("explicit publishing and withdrawal control both notes and associated photos", async () => {
  const env = await authorized();
  const created = await write(env,
    { published: true, assets: [attachment], files: { picture: png() } });
  assert.equal(created.status, 201);
  const note = created.body.note;
  const photo = note.assets[0];
  assert.equal((await call(env, "/api/notes")).body.notes.length, 1);
  let response = await handleApi(request(photo.url), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal(response.headers.get("Content-Type"), "image/png");
  await write(env, { revision: note.revision, published: false,
    assets: [{ path: photo.path, id: photo.id }] });
  response = await handleApi(request(photo.url), env);
  assert.equal(response.status, 404);
  assert.equal((await call(env, "/api/notes")).body.notes.length, 0);
  assert.equal((await handleApi(request(photo.url, { user: "jingjing" }), env)).status, 200);
});

test("member disablement blocks private photo reads even with a previously known URL", async () => {
  const env = await authorized();
  const created = await write(env, { assets: [attachment], files: { picture: png() } });
  const url = created.body.note.assets[0].url;
  assert.equal((await handleApi(request(url, { user: "longlong" }), env)).status, 200);
  await call(env, "/api/users/longlong",
    { user: "admin", method: "PATCH", body: { enabled: false } });
  assert.equal((await handleApi(request(url, { user: "longlong" }), env)).status, 404);
  assert.equal((await handleApi(request(url), env)).status, 404);
});

test("stale edits and deletes cannot overwrite newer content", async () => {
  const env = await authorized();
  const first = await write(env);
  const old = first.body.note.revision;
  const second = await write(env, { revision: old, published: true }, "jingjing");
  assert.equal(second.status, 200);
  assert.notEqual(second.body.note.revision, old);
  assert.equal((await write(env, { revision: old })).status, 409);
  assert.equal((await call(env, "/api/notes/draft:one",
    { user: "longlong", method: "DELETE", body: { revision: old } })).status, 409);
  const current = await call(env, "/api/notes");
  assert.equal(current.body.notes[0].revision, second.body.note.revision);
  assert.equal(current.body.notes[0].published, true);
});

test("two concurrent edits cannot overwrite each other", async () => {
  const env = await authorized();
  const created = await write(env);
  const revision = created.body.note.revision;
  const results = await Promise.all([
    write(env, { revision, published: true }, "longlong"),
    write(env, { revision, published: false }, "jingjing")
  ]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  const winner = results.find(result => result.status === 200).body.note;
  const notes = await call(env, "/api/notes", { user: "admin" });
  assert.equal(notes.body.notes[0].revision, winner.revision);
  assert.equal(notes.body.notes[0].published, winner.published);
});

test("authorization is checked again atomically when a delayed write commits", async () => {
  const env = await authorized();
  env.DB.beforeBatch = () => {
    env.DB.database.exec("UPDATE access_users SET enabled=0 WHERE slot='longlong'");
  };
  const response = await write(env, { assets: [attachment], files: { picture: png() } });
  assert.equal(response.status, 403);
  assert.equal((await call(env, "/api/notes", { user: "admin" })).body.notes.length, 0);
  assert.equal(env.objects.size, 0);
});

test("a note cannot borrow another note's private attachment identifier", async () => {
  const env = await authorized();
  const created = await write(env, { assets: [attachment], files: { picture: png() } });
  const photo = created.body.note.assets[0];
  const stolen = await write(env, { published: true, assets: [{ path: photo.path, id: photo.id }] },
    "longlong", "draft:other");
  assert.equal(stolen.status, 403);
  assert.equal((await call(env, "/api/notes")).body.notes.length, 0);
});

test("photo uploads reject active content and MIME/extension mismatches", async () => {
  const env = await authorized();
  const svg = new Blob(["<svg onload='alert(1)'></svg>"], { type: "image/png" });
  assert.equal((await write(env,
    { assets: [attachment], files: { picture: svg } })).status, 415);
  const mismatch = new Blob([await png().arrayBuffer()], { type: "image/jpeg" });
  assert.equal((await write(env,
    { assets: [attachment], files: { picture: mismatch } })).status, 415);
  assert.equal(env.objects.size, 0);
});

test("oversize files and malformed note bodies fail without saving assets", async () => {
  const env = await authorized();
  const large = new Blob([new Uint8Array(8 * 1024 * 1024 + 1)], { type: "image/png" });
  assert.equal((await write(env,
    { assets: [attachment], files: { picture: large } })).status, 413);
  assert.equal((await write(env, { source: "missing front matter" })).status, 400);
  assert.equal((await write(env, { path: "../outside.md" })).status, 400);
  assert.equal((await write(env, { published: "true" })).status, 400);
  assert.equal(env.objects.size, 0);
});

test("deleting a note atomically withdraws photo references and removes stored files", async () => {
  const env = await authorized();
  const created = await write(env,
    { published: true, assets: [attachment], files: { picture: png() } });
  const note = created.body.note;
  const result = await call(env, "/api/notes/draft:one",
    { user: "jingjing", method: "DELETE", body: { revision: note.revision } });
  assert.equal(result.status, 200);
  assert.equal((await handleApi(request(note.assets[0].url), env)).status, 404);
  assert.equal(env.objects.size, 0);
});

test("storage failures deny access and private metadata is never cached", async () => {
  const unavailable = await call({}, "/api/session");
  assert.equal(unavailable.status, 503);
  const env = await authorized();
  const response = await call(env, "/api/notes", { user: "longlong" });
  assert.equal(response.response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.response.headers.get("X-Content-Type-Options"), "nosniff");
});

test("photo queries return visible rows only and use the note index", async () => {
  const env = await authorized();
  const assets = [attachment], files = { picture: png() };
  const open = await write(env, { published: true, assets, files }, "longlong", "draft:public");
  const hidden = await write(env, { assets, files }, "longlong", "draft:private");
  assert.equal(open.status, 201);
  assert.equal(hidden.status, 201);
  const prepare = env.DB.prepare.bind(env.DB);
  const sizes = [];
  env.DB.prepare = sql => {
    const query = prepare(sql);
    if (!sql.includes("FROM access_photos")) return query;
    const bind = query.bind.bind(query);
    query.bind = (...values) => {
      const result = bind(...values);
      const all = result.all.bind(result);
      result.all = async () => {
        const rows = await all();
        sizes.push(rows.results.length);
        return rows;
      };
      return result;
    };
    return query;
  };
  const guest = await call(env, "/api/notes");
  assert.deepEqual(guest.body.notes.map(note => note.id), ["draft:public"]);
  assert.deepEqual(guest.body.notes[0].assets, open.body.note.assets);
  assert.deepEqual(sizes, [1]);
  const member = await call(env, "/api/notes", { user: "jingjing" });
  assert.equal(member.body.notes.length, 2);
  assert.deepEqual(sizes, [1, 2]);
  const query = "EXPLAIN QUERY PLAN SELECT * FROM access_photos WHERE note_id=?";
  const plan = env.DB.database.prepare(query).all("draft:private");
  assert.ok(plan.some(row => row.detail.includes("access_photos_note_id_idx")));
});

test("preview and production agree on imported title limits", async () => {
  const env = await authorized();
  const data = { notes: [] };
  const withTitle = length => ({
    source: "---\ntitle: " + "字".repeat(length) + "\ndate: 2026-11-30\n---\n日记正文。"
  });
  const path = "/api/notes/draft:limit";
  const accepted = withTitle(180);
  const result = previewNotes(data, path, "PUT", noteForm(accepted));
  assert.equal(result.note.source, accepted.source);
  assert.equal((await write(env, accepted, "longlong", "draft:limit")).status, 201);
  const rejected = withTitle(181);
  const actual = await write(env, rejected, "longlong", "draft:too-long");
  assert.equal(actual.status, 400);
  assert.throws(
    () => previewNotes(data, "/api/notes/draft:too-long", "PUT", noteForm(rejected)),
    { status: 400, message: actual.body.error }
  );
  assert.equal(data.notes.length, 1);
});
