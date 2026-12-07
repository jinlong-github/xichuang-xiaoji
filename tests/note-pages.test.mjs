import test from "node:test";
import assert from "node:assert/strict";
import { call, claim, fixture, member, write } from "./access-fixtures.mjs";
import { notePageSize, parseNoteCursor } from "../demo/note-page.js";
import { dispatchPreview } from "../demo/preview-api.js";
import { emptyPreview } from "../demo/preview-store.js";

test("database cursor pages are bounded, ordered and visibility-filtered", async () => {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  const saved = await write(env);
  assert.equal(saved.status, 201);
  const database = env.DB.database;
  const row = database.prepare("SELECT * FROM access_notes").get();
  database.prepare("DELETE FROM access_notes").run();
  const columns = Object.keys(row);
  const insert = database.prepare("INSERT INTO access_notes (" + columns.join(",") + ") VALUES (" +
    columns.map(() => "?").join(",") + ")");
  for (let i = 0; i < 123; i++) {
    const note = { ...row, id: "draft:page-" + String(i).padStart(3, "0"),
      created_at: Math.floor(i / 3), published: i % 2 };
    insert.run(...columns.map(column => note[column]));
  }
  const expected = database.prepare("SELECT id FROM access_notes ORDER BY created_at DESC,id")
    .all().map(note => note.id);
  const read = async user => {
    let cursor;
    const seen = [];
    do {
      const path = "/api/notes" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : "");
      const result = await call(env, path, { user });
      assert.equal(result.status, 200);
      assert.ok(result.body.notes.length <= notePageSize);
      seen.push(...result.body.notes.map(note => note.id));
      cursor = result.body.nextCursor;
    } while (cursor);
    return seen;
  };
  assert.deepEqual(await read("longlong"), expected);
  const guest = expected.filter(id => Number(id.slice(-3)) % 2);
  assert.deepEqual(await read(undefined), guest);
  assert.equal((await call(env, "/api/notes?cursor=invalid")).status, 400);
  database.close();
});

test("preview cursor pages agree with shared key order", () => {
  const data = emptyPreview();
  data.notes = Array.from({ length: 81 }, (_, i) => ({
    id: "draft:" + String(i).padStart(3, "0"), createdAt: Math.floor(i / 3)
  }));
  const keys = [];
  let cursor;
  do {
    const path = "/api/notes" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : "");
    const result = dispatchPreview(data, path, "GET", {}, "longlong");
    assert.ok(result.notes.length <= notePageSize);
    keys.push(...result.notes.map(note => note.id));
    cursor = result.nextCursor;
  } while (cursor);
  assert.equal(new Set(keys).size, 81);
  assert.equal(keys[0], "draft:078");
  assert.equal(keys.at(-1), "draft:002");
  assert.throws(() => parseNoteCursor('[-1,"x"]'), { status: 400 });
});
