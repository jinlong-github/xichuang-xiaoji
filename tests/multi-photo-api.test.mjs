import test from "node:test";
import assert from "node:assert/strict";
import { call, claim, fixture, member, png, request, write } from "./access-fixtures.mjs";
import { handleApi } from "../server/router.js";
import { createMarkdown } from "../demo/markdown.js";
import { permissionCatalog, allPermissionMask } from "../demo/permissions.js";

function source(paths) {
  return createMarkdown({ title: "Together", date: "2026-11-22",
    body: "A memory\n" + paths.map(path => "![](" + path + ")").join("\n") });
}

test("multi-photo API preserves retained IDs and removes only discarded images", async t => {
  const env = fixture();
  t.after(() => env.DB.database.close());
  await claim(env);
  await member(env, "longlong");
  await member(env, "jingjing");
  const paths = ["photos/b.png", "photos/a.png", "photos/c.png"];
  const saved = await write(env, { source: source(paths.slice(0, 2)),
    assets: paths.slice(0, 2).map((path, i) => ({ path, field: "p" + i })),
    files: { p0: png(), p1: png() } });
  assert.equal(saved.status, 201);
  const first = saved.body.note;
  assert.equal(first.assets.length, 2);
  assert.equal(env.objects.size, 2);
  const kept = first.assets[1];
  const mask = value => env.DB.database.prepare(
    "INSERT OR REPLACE INTO access_permissions VALUES (?,?,?,?,?)"
  ).run("longlong", value, "test", "admin", Date.now());
  mask(allPermissionMask & ~permissionCatalog.find(item => item.key === "photosManage").bit);
  const fields = { revision: first.revision, source: source(paths.slice(0, 2)),
    assets: first.assets.map(({ id, path }) => ({ id, path })) };
  const text = await write(env, fields);
  assert.equal(text.status, 200);
  const input = { revision: text.body.note.revision, source: source(paths.slice(1)),
    assets: [{ id: kept.id, path: kept.path }, { path: paths[2], field: "p" }],
    files: { p: png() } };
  assert.equal((await write(env, input)).status, 403);
  mask(allPermissionMask);
  const edited = await write(env, input);
  assert.equal(edited.status, 200);
  assert.equal(env.objects.size, 2);
  const list = await call(env, "/api/notes", { user: "jingjing" });
  assert.deepEqual(list.body.notes[0].assets.map(a => a.path), paths.slice(1));
  assert.equal(list.body.notes[0].assets[0].id, kept.id);
  assert.equal((await handleApi(request(first.assets[0].url, { user: "jingjing" }), env))
    .status, 404);
  const original = await handleApi(request(kept.url, { user: "jingjing" }), env);
  assert.deepEqual(Buffer.from(await original.arrayBuffer()),
    Buffer.from(await png().arrayBuffer()));
  assert.equal((await handleApi(request(kept.url), env)).status, 404);
});
