import test from "node:test";
import assert from "node:assert/strict";
import { call, claim, fixture, member, people } from "./access-fixtures.mjs";
import { decorCatalog, knownDecor, availableDecor } from "../demo/decor-catalog.js";
import { decorRequirements } from "../demo/decor-catalog.js";

const path = "/api/room/decor";
const get = (env, user = "longlong") => call(env, path, { user });
const put = (env, equipped, revision = null, user = "longlong") => call(env, path,
  { user, method: "PUT", body: { equipped, revision } });

async function ready() {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  await member(env, "jingjing");
  return env;
}

function addMemories(env, count) {
  const sql = "INSERT INTO access_notes " +
    "(id,path,source,fields_json,revision,published,created_by,updated_by,created_at,updated_at) " +
    "VALUES (?,?,?,?,?,?,?,?,?,?)";
  for (let i = 0; i < count; i++) {
    env.DB.database.prepare(sql).run("memory-" + i, "memory.md", "private text", "{}",
      "r" + i, 0, people.longlong.id, people.longlong.id, 1, 1);
  }
}

function addWish(env, id, done = true) {
  env.DB.database.prepare("INSERT INTO access_settings VALUES (?,?,?,?,?)").run(
    "room.wish." + id, JSON.stringify({ title: "private wish", done }), "r" + id,
    people.longlong.id, 1);
}

function setMask(env, mask) {
  env.DB.database.prepare("INSERT OR REPLACE INTO access_permissions VALUES (?,?,?,?,?)")
    .run("longlong", mask, "test", "admin", 1);
}

test("catalog rules are deterministic and earned items stay available", () => {
  assert.equal(new Set(decorCatalog.map(item => item.id)).size, decorCatalog.length);
  assert.deepEqual(knownDecor(["unknown", "flowers", "flowers"]), ["flowers"]);
  assert.deepEqual(availableDecor({ memories: 0, wishes: 0 }), ["flowers"]);
  assert.deepEqual(availableDecor({ memories: 0, wishes: 0 }, ["moon"]), ["flowers", "moon"]);
  assert.deepEqual(decorRequirements(["moon", "musicbox"]), { memories: 5, wishes: 3 });
});

test("guests and unbound accounts cannot access decor or progress", async () => {
  const env = await ready();
  assert.equal((await call(env, path)).status, 401);
  assert.equal((await get(env, "stranger")).status, 403);
  assert.equal((await put(env, ["flowers"], null, "stranger")).status, 403);
  const result = await get(env, "admin");
  assert.equal(result.status, 200);
  assert.equal(result.response.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(result.body.decor.progress, { memories: 0, wishes: 0 });
});

test("only actual cloud memories and completed wishes count, never their text", async () => {
  const env = await ready();
  addMemories(env, 3);
  addWish(env, "one");
  addWish(env, "two", false);
  env.DB.database.prepare("INSERT INTO access_settings VALUES (?,?,?,?,?)")
    .run("room.letter.example", '{"done":true}', "r", "a", 1);
  const result = await get(env);
  assert.deepEqual(result.body.decor.progress, { memories: 3, wishes: 1 });
  assert.deepEqual(result.body.decor.available, ["flowers", "frame", "cushion", "garland"]);
  assert.equal(JSON.stringify(result.body).includes("private text"), false);
  assert.equal(JSON.stringify(result.body).includes("private wish"), false);
  assert.equal((await put(env, ["musicbox"])).status, 409);
});

test("partners share equipped decorations and can remove and restore earned ones", async () => {
  const env = await ready();
  addMemories(env, 1);
  addWish(env, "one");
  const saved = await put(env, ["frame", "cushion"]);
  assert.equal(saved.status, 200);
  assert.deepEqual((await get(env, "jingjing")).body.decor.equipped, ["frame", "cushion"]);
  env.DB.database.exec("DELETE FROM access_notes");
  env.DB.database.exec("DELETE FROM access_settings WHERE key LIKE 'room.wish.%'");
  const state = (await get(env)).body.decor;
  assert.deepEqual(state.progress, { memories: 0, wishes: 0 });
  assert.deepEqual(state.earned, ["frame", "cushion"]);
  const removed = await put(env, [], state.revision, "jingjing");
  assert.equal(removed.status, 200);
  assert.equal((await put(env, ["frame"], removed.body.decor.revision)).status, 200);
});

test("unknown or duplicate ids and forged progress cannot unlock items", async () => {
  const env = await ready();
  for (const ids of [null, ["unknown"], ["flowers", "flowers"]]) {
    assert.equal((await put(env, ids)).status, 400);
  }
  assert.equal((await call(env, path, { user: "longlong", method: "PUT",
    body: { equipped: ["flowers"] } })).status, 400);
  const forged = await call(env, path, { user: "longlong", method: "PUT",
    body: { equipped: ["moon"], revision: null, earned: ["moon"], progress: { memories: 999 } } });
  assert.equal(forged.status, 409);
  assert.deepEqual((await get(env)).body.decor.equipped, []);
});

test("revision conflicts prevent overwriting a partner's arrangement", async () => {
  const env = await ready();
  const first = (await put(env, ["flowers"])).body.decor;
  const results = await Promise.all([put(env, [], first.revision),
    put(env, ["flowers"], first.revision, "jingjing")]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  assert.equal((await put(env, [], first.revision)).status, 409);
});

test("read-only members cannot change decor; commit-time revocation is checked", async () => {
  const env = await ready();
  setMask(env, 61);
  assert.equal((await get(env)).status, 200);
  assert.equal((await put(env, ["flowers"])).status, 403);
  setMask(env, 63);
  env.DB.beforeBatch = () => setMask(env, 61);
  assert.equal((await put(env, ["flowers"])).status, 403);
  assert.equal((await get(env)).body.decor.revision, null);
});

test("a reopened wish or deleted memory cannot unlock an item during a racing commit", async () => {
  const env = await ready();
  addMemories(env, 1);
  addWish(env, "one");
  env.DB.beforeBatch = () => env.DB.database.prepare("DELETE FROM access_notes").run();
  assert.equal((await put(env, ["frame"])).status, 409);
  env.DB.beforeBatch = () => env.DB.database.prepare(
    "UPDATE access_settings SET value_json=?, revision=? WHERE key=?")
    .run('{"done":false}', "new", "room.wish.one");
  assert.equal((await put(env, ["cushion"])).status, 409);
  assert.deepEqual((await get(env)).body.decor.earned, []);
  assert.equal(env.DB.database.prepare(
    "SELECT COUNT(*) AS n FROM access_audit WHERE action='room.decor.update'").get().n, 0);
});
