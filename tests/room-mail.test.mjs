import test from "node:test";
import assert from "node:assert/strict";
import { call, claim, fixture, member, people } from "./access-fixtures.mjs";
import { dispatchPreview } from "../demo/preview-api.js";
import { emptyPreview } from "../demo/preview-store.js";
import { filterWishes, filterLetters, roomPage, replyTitle } from "../demo/room-list-model.js";

const path = "/api/room/letters";
const get = (env, user) => call(env, path, { user });
const send = (env, user, replyTo) => call(env, path, { user, method: "POST",
  body: { title: "Our letter", message: "Private message", replyTo } });
const receipt = (env, user, letter) => call(env, path + "/" + letter.id, {
  user, method: "PATCH", body: { action: "read", revision: letter.revision } });
const withdraw = (env, user, letter) => call(env, path + "/" + letter.id, {
  user, method: "DELETE", body: { revision: letter.revision } });

async function ready(t) {
  const env = fixture();
  t.after(() => env.DB.database.close());
  await claim(env);
  await member(env, "longlong");
  await member(env, "jingjing");
  return env;
}

test("receipts preserve sender, timestamps, ordering and withdrawal rights", async t => {
  const env = await ready(t);
  const first = (await send(env, "longlong")).body.letter;
  assert.equal(first.readAt, null);
  assert.equal((await receipt(env, "longlong", first)).status, 404);
  assert.equal((await receipt(env, "admin", first)).status, 403);
  const result = await receipt(env, "jingjing", first);
  assert.equal(result.status, 200);
  const read = result.body.letter;
  assert.ok(read.readAt >= first.createdAt);
  assert.equal(read.direction, "received");
  for (const field of ["from", "to", "title", "message", "createdAt", "updatedAt"]) {
    assert.equal(read[field], first[field]);
  }
  assert.notEqual(read.revision, first.revision);
  const sent = (await get(env, "longlong")).body.letters[0];
  assert.deepEqual(sent, { ...read, direction: "sent" });
  assert.deepEqual((await receipt(env, "jingjing", first)).body.letter, read);
  assert.equal((await withdraw(env, "jingjing", read)).status, 404);
  assert.equal((await withdraw(env, "longlong", first)).status, 409);
  assert.equal((await withdraw(env, "longlong", sent)).status, 200);
  assert.deepEqual((await get(env, "jingjing")).body.letters, []);
});

test("read-only recipients and transaction-time revocation cannot confirm reading", async t => {
  const env = await ready(t);
  const letter = (await send(env, "longlong")).body.letter;
  const mask = value => env.DB.database.prepare(
    "INSERT OR REPLACE INTO access_permissions VALUES (?,?,?,?,?)"
  ).run("jingjing", value, "test", "admin", Date.now());
  mask(0);
  assert.equal((await get(env, "jingjing")).status, 200);
  assert.equal((await receipt(env, "jingjing", letter)).status, 403);
  mask(63);
  env.DB.beforeBatch = () => mask(0);
  assert.equal((await receipt(env, "jingjing", letter)).status, 403);
  assert.equal((await get(env, "longlong")).body.letters[0].readAt, null);
});

test("replies only target the original sender while still bound to the current slot", async t => {
  const env = await ready(t);
  const letter = (await send(env, "jingjing")).body.letter;
  assert.equal((await send(env, "jingjing", letter.id)).status, 409);
  const reply = await send(env, "longlong", letter.id);
  assert.equal(reply.status, 201);
  assert.equal(reply.body.letter.replyTo, letter.id);
  env.DB.database.prepare("UPDATE access_users SET subject=?,email=? WHERE slot='jingjing'")
    .run(people.stranger.id, people.stranger.email);
  assert.equal((await send(env, "longlong", letter.id)).status, 409);
  assert.deepEqual((await get(env, "stranger")).body.letters, []);
});

test("withdrawal during reply or receipt is rejected atomically", async t => {
  const env = await ready(t);
  const original = (await send(env, "longlong")).body.letter;
  const remove = () => env.DB.database.prepare(
    "DELETE FROM access_settings WHERE key LIKE ?"
  ).run("room.letter.%." + original.id);
  env.DB.beforeBatch = remove;
  assert.equal((await send(env, "jingjing", original.id)).status, 409);
  const another = (await send(env, "longlong")).body.letter;
  env.DB.beforeBatch = () => env.DB.database.prepare(
    "DELETE FROM access_settings WHERE key LIKE ?"
  ).run("room.letter.%." + another.id);
  assert.equal((await receipt(env, "jingjing", another)).status, 409);
  assert.deepEqual((await get(env, "longlong")).body.letters, []);
});

test("preview receipt, reply and withdrawal use the same mailbox semantics", () => {
  const data = emptyPreview();
  const api = (user, method, body = {}, suffix = "") =>
    dispatchPreview(data, path + suffix, method, body, user, 1796650000000);
  const first = api("longlong", "POST", { title: "Hi", message: "Miss you" }).letter;
  const suffix = "/" + first.id;
  const input = { action: "read", revision: first.revision };
  assert.throws(() => api("longlong", "PATCH", input, suffix), { status: 404 });
  const read = api("jingjing", "PATCH", input, suffix).letter;
  assert.equal(read.direction, "received");
  assert.equal(api("longlong", "GET").letters[0].readAt, read.readAt);
  assert.deepEqual(api("jingjing", "PATCH", input, suffix).letter, read);
  const reply = api("jingjing", "POST", { title: "Re: Hi", message: "Me too",
    replyTo: first.id }).letter;
  assert.equal(reply.replyTo, first.id);
  api("longlong", "DELETE", { revision: read.revision }, suffix);
  assert.throws(() => api("jingjing", "POST", { title: "Re", message: "Late",
    replyTo: first.id }), { status: 409 });
});

test("search and paging keep all original records and never exceed twelve cards", () => {
  const items = Array.from({ length: 61 }, (_, i) => ({ id: i, title: "愿望 " + i,
    detail: i % 2 ? "一起旅行" : "看海", done: i % 3 === 0,
    message: "Message " + i, readAt: i % 2 ? i : null }));
  assert.equal(filterWishes(items, "旅行", "all").length, 30);
  assert.ok(filterWishes(items, "", "done").every(item => item.done));
  assert.equal(filterLetters(items, "MESSAGE", "read").length, 30);
  const page = roomPage(filterWishes(items, "", "all"), 20);
  assert.equal(page.page, 5);
  assert.equal(page.items.length, 1);
  assert.equal(roomPage(items, 0).items.length, 12);
  assert.equal(items.length, 61);
});

test("reply subjects keep the 120-unit limit without splitting a surrogate pair", () => {
  assert.equal(replyTitle("Re: Hello"), "Re: Hello");
  assert.equal(replyTitle("x".repeat(120)).length, 120);
  const base = "爱".repeat(114);
  assert.equal(replyTitle(base + "🌙!"), "Re: " + base + "🌙");
  assert.equal(replyTitle(base + "你🌙"), "Re: " + base + "你");
});
