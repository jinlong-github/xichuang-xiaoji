import test from "node:test";
import assert from "node:assert/strict";
import { call, claim, fixture, member, people } from "./access-fixtures.mjs";
import { ritualDay } from "../server/room-companion.js";

const path = kind => "/api/room/" + kind;
const get = (env, kind, user = "longlong") => call(env, path(kind), { user });
const put = (env, kind, revision, data, user = "longlong") => call(env, path(kind),
  { user, method: "PUT", body: { ...data, revision } });
const clock = () => Date.now();

async function ready() {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  await member(env, "jingjing");
  return env;
}

function mask(env, value, slot = "longlong") {
  env.DB.database.prepare("INSERT OR REPLACE INTO access_permissions VALUES (?,?,?,?,?)")
    .run(slot, value, "test", "admin", clock());
}

function rebind(env) {
  env.DB.database.prepare("UPDATE access_users SET subject=?,email=? WHERE slot='jingjing'")
    .run(people.stranger.id, people.stranger.email);
}

function stored(env, key) {
  return JSON.parse(env.DB.database.prepare("SELECT value_json FROM access_settings WHERE key=?")
    .get("room." + key).value_json);
}

test("new shared endpoints deny guests; partner-only endpoints also deny admins", async () => {
  const env = await ready();
  for (const kind of ["pet", "ritual", "signal", "game/gomoku", "game/junqi"]) {
    assert.equal((await call(env, path(kind))).status, 401);
    assert.equal((await get(env, kind, "stranger")).status, 403);
  }
  for (const kind of ["signal", "game/gomoku", "game/junqi"]) {
    assert.equal((await get(env, kind, "admin")).status, 403);
  }
  for (const kind of ["pet", "ritual"]) {
    assert.equal((await get(env, kind, "admin")).status, 200);
  }
});

test("pet care is shared, increments only on accepted actions and never decays", async () => {
  const env = await ready();
  const first = (await get(env, "pet")).body.pet;
  assert.equal(first.count, 0);
  assert.equal(first.level, 1);
  const saved = await put(env, "pet", first.revision, { action: "feed", count: 999 });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.pet.count, 1);
  assert.deepEqual((await get(env, "pet", "jingjing")).body.pet, saved.body.pet);
  assert.equal((await put(env, "pet", saved.body.pet.revision, { action: "pet" })).status, 429);
  assert.equal((await put(env, "pet", saved.body.pet.revision, { action: "fake" })).status, 400);
  assert.equal((await put(env, "pet", null, { action: "play" })).status, 409);
});

test("pet grows at documented thresholds and rejects racing permission changes", async () => {
  const env = await ready();
  for (const count of [2, 9, 19]) {
    const value = { count, last: "pet", lastAt: 0, by: "longlong" };
    env.DB.database.prepare("INSERT OR REPLACE INTO access_settings VALUES (?,?,?,?,?)")
      .run("room.pet", JSON.stringify(value), "r" + count, people.longlong.id, 1);
    const result = await put(env, "pet", "r" + count, { action: "play" });
    assert.equal(result.body.pet.level, count === 2 ? 2 : count === 9 ? 3 : 4);
  }
  const rev = (await get(env, "pet")).body.pet.revision;
  mask(env, 61);
  assert.equal((await put(env, "pet", rev, { action: "feed" })).status, 403);
  mask(env, 63);
  env.DB.database.prepare("DELETE FROM access_settings WHERE key='room.pet'").run();
  env.DB.beforeBatch = () => mask(env, 61);
  assert.equal((await put(env, "pet", null, { action: "feed" })).status, 403);
});

test("shared daily choices use Beijing day and reject stale dates", async () => {
  const env = await ready();
  const day = ritualDay();
  assert.equal(ritualDay(Date.parse("2026-12-03T16:00:00Z")),
    ritualDay(Date.parse("2026-12-03T15:59:59Z")) + 1);
  env.DB.database.prepare("INSERT INTO access_settings VALUES (?,?,?,?,?)")
    .run("room.ritual", JSON.stringify({ day: day - 1, question: 7, date: 9 }), "old", "a", 1);
  const first = (await get(env, "ritual")).body.ritual;
  assert.deepEqual(first, { day, question: 0, date: 0, revision: "old" });
  assert.equal((await put(env, "ritual", "old", { day: day - 1, kind: "question" })).status, 409);
  const saved = await put(env, "ritual", "old", { day, kind: "question", question: 999 });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.ritual.question, 1);
  assert.equal(saved.body.ritual.date, 0);
  assert.deepEqual((await get(env, "ritual", "jingjing")).body.ritual, saved.body.ritual);
  assert.equal((await put(env, "ritual", "old", { day, kind: "date" })).status, 409);
});

test("signals are directed to the real partner, bounded and throttled", async () => {
  const env = await ready();
  assert.equal((await put(env, "signal", null, { kind: "bad" })).status, 400);
  const sent = await put(env, "signal", null, { kind: "hug", to: "stranger" });
  assert.equal(sent.status, 200);
  const other = (await get(env, "signal", "jingjing")).body.signal;
  assert.deepEqual(other.received, sent.body.signal.sent);
  assert.equal(other.sent, null);
  assert.equal(JSON.stringify(other).includes(people.longlong.id), false);
  assert.equal((await put(env, "signal", sent.body.signal.revision, { kind: "miss" })).status, 429);
  const reply = await put(env, "signal", null, { kind: "goodnight" }, "jingjing");
  assert.equal(reply.status, 200);
  assert.equal((await get(env, "signal")).body.signal.received.kind, "goodnight");
});

test("rebound and disabled accounts cannot inherit or receive old signals", async () => {
  const env = await ready();
  assert.equal((await put(env, "signal", null, { kind: "kiss" })).status, 200);
  rebind(env);
  assert.equal((await get(env, "signal", "jingjing")).status, 403);
  assert.equal((await get(env, "signal", "stranger")).body.signal.received, null);
  const view = (await get(env, "signal")).body.signal;
  assert.equal(view.sent, null);
  env.DB.beforeBatch = () => env.DB.database.prepare(
    "UPDATE access_users SET enabled=0 WHERE slot='jingjing'").run();
  assert.equal((await put(env, "signal", view.revision, { kind: "hug" })).status, 409);
  assert.equal((await get(env, "signal")).body.signal.ready, false);
});

test("online Gomoku enforces turns, occupied cells, revision and victory", async () => {
  const env = await ready();
  const kind = "game/gomoku";
  let saved = await put(env, kind, null, { action: "start" }, "jingjing");
  assert.equal(saved.status, 200);
  let match = saved.body.match;
  assert.equal(match.seat, 1);
  assert.equal((await put(env, kind, match.revision, { action: "place", index: 0 },
    "jingjing")).status, 409);
  assert.equal((await put(env, kind, match.revision, { action: "start" })).status, 409);
  for (let i = 0; i < 9; i++) {
    const index = i % 2 ? 15 + (i - 1) / 2 : i / 2;
    const user = i % 2 ? "jingjing" : "longlong";
    const rev = match.revision;
    saved = await put(env, kind, rev, { action: "place", index, turn: 9 }, user);
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    match = saved.body.match;
    assert.equal((await put(env, kind, rev, { action: "place", index: 10 }, user)).status, 409);
    if (i === 0) assert.equal((await put(env, kind, match.revision,
      { action: "place", index }, "jingjing")).status, 400);
  }
  assert.equal(match.game.finished, true);
  assert.equal(match.game.board.winner, 1);
  assert.equal(match.game.board.moves, 9);
  assert.deepEqual((await get(env, kind, "jingjing")).body.match.game, match.game);
  assert.equal((await put(env, kind, match.revision, { action: "place", index: 20 })).status, 409);
  assert.equal((await put(env, kind, match.revision, { action: "start" })).status, 200);
});

test("online Junqi never returns hidden ranks, camps, or private history", async () => {
  const env = await ready();
  const kind = "game/junqi";
  const initial = (await put(env, kind, null, { action: "start" })).body.match;
  assert.equal(initial.game.board.board.length, 50);
  assert.ok(initial.game.board.board.every(piece => Object.keys(piece).join() === "faceUp"));
  const secret = stored(env, "game.junqi");
  assert.ok(secret.board.board.every(piece => piece.kind && piece.team));
  const next = await put(env, kind, initial.revision, { action: "flip", index: 0 });
  assert.equal(next.status, 200);
  const match = next.body.match;
  assert.deepEqual(match.game.board.board[0], { ...secret.board.board[0], faceUp: true });
  assert.ok(match.game.board.board.slice(1).every(piece => Object.keys(piece).join() === "faceUp"));
  assert.equal(Object.hasOwn(match.game.board, "history"), false);
  assert.equal(Object.hasOwn(match.game, "pair"), false);
  assert.equal((await put(env, kind, match.revision, { action: "flip", index: 1 })).status, 409);
  assert.equal((await put(env, kind, match.revision, { action: "move", from: 1, to: 2 },
    "jingjing")).status, 400);
  const end = await put(env, kind, match.revision, { action: "resign" }, "jingjing");
  assert.equal(end.body.match.game.resigned, 1);
  assert.equal(end.body.match.game.finished, true);
});

test("online matches cannot be overwritten concurrently or inherited after rebind", async () => {
  const env = await ready();
  const kind = "game/gomoku";
  const first = (await put(env, kind, null, { action: "start" })).body.match;
  const attempts = await Promise.all([0, 1].map(index => put(env, kind, first.revision,
    { action: "place", index })));
  assert.deepEqual(attempts.map(value => value.status).sort(), [200, 409]);
  const view = (await get(env, kind)).body.match;
  assert.equal(view.game.board.moves, 1);
  env.DB.beforeBatch = () => rebind(env);
  assert.equal((await put(env, kind, view.revision, { action: "place", index: 15 },
    "jingjing")).status, 403);
  assert.equal((await get(env, kind, "stranger")).body.match.game, null);
  assert.equal((await get(env, kind)).body.match.game, null);
  const newGame = await put(env, kind, view.revision, { action: "start" }, "stranger");
  assert.equal(newGame.status, 200);
  assert.notEqual(newGame.body.match.game.id, first.game.id);
});

test("mutations enforce origin and permissions, including commit-time changes", async () => {
  const env = await ready();
  const cases = [["pet", { action: "pet" }], ["ritual", { day: ritualDay(), kind: "date" }],
    ["signal", { kind: "miss" }], ["game/gomoku", { action: "start" }]];
  for (const [kind, body] of cases) {
    assert.equal((await call(env, path(kind), { user: "longlong", method: "PUT",
      origin: "https://evil.test", body: { ...body, revision: null } })).status, 403);
    mask(env, 0);
    assert.equal((await put(env, kind, null, body)).status, 403);
    mask(env, 63);
    env.DB.beforeBatch = () => mask(env, 0);
    assert.equal((await put(env, kind, null, body)).status, 403);
    mask(env, 63);
  }
  assert.equal(env.DB.database.prepare("SELECT COUNT(*) AS n FROM access_settings").get().n, 0);
});
