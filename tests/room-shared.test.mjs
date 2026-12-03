import test from "node:test";
import assert from "node:assert/strict";
import { call, claim, fixture, member, people } from "./access-fixtures.mjs";

const wishes = "/api/room/wishes";
const letters = "/api/room/letters";
const post = (env, path, body, user = "longlong") => call(env, path,
  { user, method: "POST", body });
const get = (env, path, user) => call(env, path, { user });
const edit = (env, path, body, user = "jingjing") => call(env, path,
  { user, method: "PATCH", body });
const remove = (env, path, rev, user = "longlong") => call(env, path,
  { user, method: "DELETE", body: { revision: rev } });

async function ready() {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  await member(env, "jingjing");
  return env;
}

function setMask(env, slot, mask) {
  env.DB.database.prepare("INSERT OR REPLACE INTO access_permissions " +
    "(slot,mask,revision,updated_by,updated_at) VALUES (?,?,?,?,?)")
    .run(slot, mask, "room-test-revision", "admin-test", Date.now());
}

function replacePartner(env) {
  env.DB.database.prepare("UPDATE access_users SET subject=?,email=? WHERE slot=?")
    .run(people.stranger.id, people.stranger.email, "jingjing");
}

test("wish lists are private and the administrator cannot read the partner mailbox", async () => {
  const env = await ready();
  for (const [who, status] of [[undefined, 401], ["stranger", 403]]) {
    assert.equal((await get(env, wishes, who)).status, status);
    assert.equal((await get(env, letters, who)).status, status);
    assert.equal((await call(env, wishes, { user: who, method: "POST", body: {} })).status, status);
  }
  assert.equal((await get(env, wishes, "admin")).status, 200);
  assert.equal((await get(env, letters, "admin")).status, 403);
  assert.equal((await post(env, letters, { title: "hello", message: "hi" }, "admin")).status, 403);
});

test("both partners share wishes with completion, reopening, editing and deletion", async () => {
  const env = await ready();
  const first = await post(env, wishes, { title: " 一起看海 ", detail: "周末", createdBy: "admin" });
  assert.equal(first.status, 201);
  const wish = first.body.wish;
  assert.equal(wish.title, "一起看海");
  assert.equal(wish.createdBy, "longlong");
  assert.equal(wish.done, false);
  assert.deepEqual((await get(env, wishes, "jingjing")).body.wishes, [wish]);
  const path = wishes + "/" + wish.id;
  const update = await edit(env, path, { revision: wish.revision, done: true, detail: "下周" });
  assert.equal(update.status, 200);
  assert.equal(update.body.wish.done, true);
  assert.ok(update.body.wish.completedAt);
  assert.equal(update.body.wish.detail, "下周");
  assert.equal(update.body.wish.createdBy, "longlong");
  const reopened = await edit(env, path, { revision: update.body.wish.revision, done: false });
  assert.equal(reopened.body.wish.completedAt, null);
  assert.equal((await remove(env, path, reopened.body.wish.revision)).status, 200);
  assert.deepEqual((await get(env, wishes, "jingjing")).body.wishes, []);
});

test("wish revisions reject competing edits and stale deletion", async () => {
  const env = await ready();
  const { wish } = (await post(env, wishes, { title: "旅行" })).body;
  const path = wishes + "/" + wish.id;
  const result = await Promise.all(["甲", "乙"].map(title => edit(env, path,
    { title, revision: wish.revision })));
  assert.deepEqual(result.map(item => item.status).sort(), [200, 409]);
  assert.equal((await remove(env, path, wish.revision)).status, 409);
  const stored = (await get(env, wishes, "longlong")).body.wishes[0];
  assert.notEqual(stored.revision, wish.revision);
});

test("permission switches and commit-time revocation protect wish mutations", async () => {
  const env = await ready();
  const { wish } = (await post(env, wishes, { title: "旅行" })).body;
  const path = wishes + "/" + wish.id;
  setMask(env, "longlong", 0);
  assert.equal((await post(env, wishes, { title: "新愿望" })).status, 403);
  assert.equal((await get(env, wishes, "longlong")).status, 200);
  assert.equal((await remove(env, path, wish.revision)).status, 403);
  setMask(env, "jingjing", 63);
  env.DB.beforeBatch = () => setMask(env, "jingjing", 61);
  assert.equal((await edit(env, path, { revision: wish.revision, done: true })).status, 403);
  assert.equal((await get(env, wishes, "jingjing")).body.wishes[0].done, false);
});

test("wish input is bounded, typed and same-origin", async () => {
  const env = await ready();
  for (const value of [{ title: " " }, { title: "x".repeat(121) }, { title: "x", detail: 4 }]) {
    assert.equal((await post(env, wishes, value)).status, 400);
  }
  assert.equal((await call(env, wishes, { user: "longlong", method: "POST",
    origin: "https://evil.example.test", body: { title: "wish" } })).status, 403);
  const { wish } = (await post(env, wishes, { title: "wish" })).body;
  assert.equal((await edit(env, wishes + "/" + wish.id,
    { revision: wish.revision, done: "true" })).status, 400);
});

test("letters are delivered to the bound partner, not the supplied recipient", async () => {
  const env = await ready();
  const first = await post(env, letters,
    { title: "亲爱的", message: "今天也想你", from: "admin", to: "stranger" });
  assert.equal(first.status, 201);
  const letter = first.body.letter;
  assert.equal(letter.from, "longlong");
  assert.equal(letter.to, "jingjing");
  assert.equal(letter.direction, "sent");
  const received = (await get(env, letters, "jingjing")).body.letters;
  assert.deepEqual(received, [{ ...letter, direction: "received" }]);
  assert.deepEqual((await get(env, letters, "longlong")).body.letters, [letter]);
  assert.equal(JSON.stringify(received).includes(people.jingjing.id), false);
  const denied = await remove(env, letters + "/" + letter.id, letter.revision, "jingjing");
  assert.equal(denied.status, 404);
  assert.equal((await remove(env, letters + "/" + letter.id, letter.revision)).status, 200);
  assert.deepEqual((await get(env, letters, "jingjing")).body.letters, []);
});

test("a replacement account does not inherit the former partner's letters", async () => {
  const env = await ready();
  const sent = await post(env, letters, { title: "给你", message: "仅原收件人" });
  const reply = await post(env, letters, { title: "回信", message: "仅原发送人" }, "jingjing");
  assert.equal(sent.status, 201);
  assert.equal(reply.status, 201);
  replacePartner(env);
  assert.equal((await get(env, letters, "jingjing")).status, 403);
  assert.deepEqual((await get(env, letters, "stranger")).body.letters, []);
  assert.equal((await get(env, letters, "longlong")).body.letters.length, 2);
  assert.equal((await post(env, letters, { title: "新信", message: "新的收件人" })).status, 201);
  assert.equal((await get(env, letters, "stranger")).body.letters.length, 1);
});

test("sending checks both the current binding and write permission at commit time", async () => {
  const env = await ready();
  const body = { title: "问候", message: "晚安" };
  env.DB.beforeBatch = () => replacePartner(env);
  assert.equal((await post(env, letters, body)).status, 409);
  assert.deepEqual((await get(env, letters, "stranger")).body.letters, []);
  env.DB.beforeBatch = () => setMask(env, "longlong", 62);
  assert.equal((await post(env, letters, body)).status, 403);
  assert.deepEqual((await get(env, letters, "longlong")).body.letters, []);
  setMask(env, "longlong", 63);
  env.DB.database.prepare("UPDATE access_users SET enabled=0 WHERE slot='jingjing'").run();
  assert.equal((await post(env, letters, body)).status, 409);
});

test("letter withdrawal checks revision, permission and content bounds", async () => {
  const env = await ready();
  for (const value of [{ title: "空信", message: " " }, { title: "信", message: "x".repeat(2001) }]) {
    assert.equal((await post(env, letters, value)).status, 400);
  }
  const { letter } = (await post(env, letters, { title: "信", message: "想你" })).body;
  const path = letters + "/" + letter.id;
  assert.equal((await remove(env, path, "stale-revision")).status, 409);
  setMask(env, "longlong", 59);
  assert.equal((await remove(env, path, letter.revision)).status, 403);
  assert.equal((await get(env, letters, "jingjing")).body.letters.length, 1);
});
