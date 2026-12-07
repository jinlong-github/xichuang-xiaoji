import test from "node:test";
import assert from "node:assert/strict";
import { fixture, call, claim, member, people } from "./access-fixtures.mjs";
import { emptyPreview } from "../demo/preview-store.js";
import { dispatchPreview } from "../demo/preview-api.js";
import { answerMemory, answerTopic } from "../demo/daily-answer-model.js";

const path = "/api/room/answers";
const get = async (env, user = "longlong") => {
  const result = await call(env, path, { user });
  assert.equal(result.status, 200);
  return result.body.answer;
};
const put = (env, user, base, text, action = "set") => call(env, path, {
  user, method: "PUT", body: { day: base.day, offset: base.offset,
    pairVersion: base.pairVersion, revision: base.revision, action, text }
});
async function ready(t) {
  const env = fixture();
  t.after(() => env.DB.database.close());
  await claim(env);
  await member(env, "longlong");
  await member(env, "jingjing");
  return env;
}

test("answers reveal only after both current partners submit", async t => {
  const env = await ready(t);
  assert.equal((await call(env, path)).status, 401);
  assert.equal((await call(env, path, { user: "admin" })).status, 403);
  assert.equal((await call(env, path + "/history", { user: "admin" })).status, 403);
  const first = await get(env);
  const second = await get(env, "jingjing");
  assert.equal(first.ready, true);
  assert.equal((await put(env, "longlong", first, "First private reply")).status, 200);
  const hidden = await get(env, "jingjing");
  assert.equal(hidden.partnerAnswered, true);
  assert.equal(hidden.other, null);
  const history = await call(env, path + "/history", { user: "jingjing" });
  assert.equal(history.body.history[0].other, null);
  assert.ok(!JSON.stringify(history.body).includes("First private reply"));
  const reply = await put(env, "jingjing", second, "Second private reply");
  assert.equal(reply.status, 200);
  assert.equal(reply.body.answer.other, "First private reply");
  const revealed = await get(env);
  assert.equal(revealed.other, "Second private reply");
  assert.equal((await put(env, "longlong", first, "Stale reply")).status, 409);
  assert.equal((await put(env, "longlong", revealed, "", "clear")).status, 200);
  assert.equal((await get(env)).other, null);
  assert.equal((await get(env, "jingjing")).own, "Second private reply");
  assert.equal((await get(env, "jingjing")).other, null);
});

test("changing topics preserves prior answers and rejects the old topic token", async t => {
  const env = await ready(t);
  const first = await get(env);
  const saved = (await put(env, "longlong", first, "Original topic")).body.answer;
  const ritual = await call(env, "/api/room/ritual", { user: "longlong" });
  const value = ritual.body.ritual;
  const changed = await call(env, "/api/room/ritual", { user: "longlong", method: "PUT",
    body: { kind: "question", day: value.day, revision: value.revision } });
  assert.equal(changed.status, 200);
  const next = await get(env);
  assert.notEqual(next.offset, first.offset);
  assert.equal(next.own, "");
  assert.equal((await put(env, "longlong", saved, "Wrong topic")).status, 409);
  assert.equal((await put(env, "longlong", next, "New topic")).status, 200);
  const history = await call(env, path + "/history", { user: "longlong" });
  assert.deepEqual(history.body.history.map(item => item.own).sort(),
    ["New topic", "Original topic"]);
});

test("read-only permissions and member replacement block answer writes and old content", async t => {
  const env = await ready(t);
  const first = await get(env);
  assert.equal((await put(env, "longlong", first, "Old pair reply")).status, 200);
  const second = await get(env, "jingjing");
  assert.equal((await put(env, "jingjing", second, "Old partner reply")).status, 200);
  const current = await get(env);
  env.DB.database.prepare("INSERT OR REPLACE INTO access_permissions VALUES (?,?,?,?,?)")
    .run("longlong", 1, "test", "admin", Date.now());
  assert.equal((await put(env, "longlong", current, "No edit permission")).status, 403);
  env.DB.database.prepare("UPDATE access_permissions SET mask=63 WHERE slot='longlong'").run();
  env.DB.database.prepare("UPDATE access_users SET subject=?,email=? WHERE slot='jingjing'")
    .run(people.stranger.id, people.stranger.email);
  const replaced = await get(env);
  assert.notEqual(replaced.pairVersion, current.pairVersion);
  assert.equal(replaced.own, "");
  assert.equal(replaced.other, null);
  assert.equal((await put(env, "longlong", current, "Old pair token")).status, 409);
  const history = await call(env, path + "/history", { user: "longlong" });
  assert.deepEqual(history.body.history, []);
  assert.equal((await call(env, path, { user: "jingjing" })).status, 403);
});

test("pair guard is checked again inside the answer write transaction", async t => {
  const env = await ready(t);
  const base = await get(env);
  env.DB.beforeBatch = () => {
    env.DB.database.prepare("UPDATE access_users SET enabled=0 WHERE slot='jingjing'").run();
  };
  assert.equal((await put(env, "longlong", base, "Must not persist")).status, 409);
  const current = await get(env);
  assert.equal(current.ready, false);
  assert.equal(current.own, "");
  assert.equal(env.DB.database.prepare(
    "SELECT COUNT(*) AS count FROM access_settings WHERE key LIKE 'room.answer.%'"
  ).get().count, 0);
});

test("preview and civil-day model preserve history while isolating daily drafts", () => {
  const data = emptyPreview();
  delete data.answers;
  const now = Date.parse("2026-12-07T15:59:59Z");
  const api = (user, method = "GET", input = {}, time = now, route = path) =>
    dispatchPreview(data, route, method, input, user, time);
  const first = api("longlong").answer;
  const input = { day: first.day, offset: first.offset, pairVersion: first.pairVersion,
    revision: first.revision, action: "set", text: "Before midnight" };
  assert.equal(api("longlong", "PUT", input).answer.own, input.text);
  assert.equal(api("jingjing").answer.other, null);
  const partner = api("jingjing", "PUT", { ...input, text: "Partner reply" }).answer;
  assert.equal(partner.other, input.text);
  const next = api("longlong", "GET", {}, now + 1000).answer;
  assert.equal(next.day, first.day + 1);
  assert.equal(next.own, "");
  assert.throws(() => api("longlong", "PUT", input, now + 1000), { status: 409 });
  const previous = api("longlong", "GET", {}, now + 1000, path + "/history").history[0];
  assert.equal(previous.own, input.text);
  assert.equal(previous.other, "Partner reply");
  assert.deepEqual(answerMemory(previous, "longlong"), {
    title: first.prompt[0], date: "2026-12-07", mine: input.text
  });
  assert.equal(answerMemory(partner, "jingjing").yours, "Partner reply");
  assert.notEqual(answerTopic(null, now).day, answerTopic(null, now + 1000).day);
});
