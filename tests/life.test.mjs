import test from "node:test";
import assert from "node:assert/strict";
import { call, claim, fixture, member, people } from "./access-fixtures.mjs";
import { dispatchPreview } from "../demo/preview-api.js";
import { emptyPreview } from "../demo/preview-store.js";
import { beijingDay } from "../demo/story-time.js";
import { calendarDays, daysBetween, nextPlan, shiftMonth, validDay } from "../demo/life-model.js";

const path = kind => "/api/room/" + kind;
const plan = { action: "add", date: "2027-01-01", kind: "date", title: "一起看日出",
  detail: "带相机", place: "海边" };
const put = (env, kind, body, user = "longlong") => call(env, path(kind),
  { user, method: "PUT", body });
const get = (env, kind, user = "longlong") => call(env, path(kind), { user });
const preview = (data, kind, method = "GET", input = {}, slot = "longlong", now) =>
  dispatchPreview(data, path(kind), method, input, slot, now);

async function ready() {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  await member(env, "jingjing");
  return env;
}

function mask(env, value) {
  env.DB.database.prepare("INSERT OR REPLACE INTO access_permissions VALUES (?,?,?,?,?)")
    .run("longlong", value, "test", "admin", Date.now());
}

test("calendar handles leap days, year boundaries and civil-day countdowns", () => {
  assert.equal(validDay("2028-02-29"), true);
  assert.equal(validDay("2027-02-29"), false);
  assert.equal(validDay("2027-13-01"), false);
  assert.equal(calendarDays("2028-02").filter(Boolean).length, 29);
  assert.equal(calendarDays("2027-02")[0], "2027-02-01");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(daysBetween("2026-12-31", "2027-01-02"), 2);
  const items = [{ date: "2026-12-01" }, { date: "2026-12-05", done: true },
    { date: "2026-12-06", done: false }];
  assert.equal(nextPlan(items, "2026-12-04"), items[2]);
});

test("plans persist for both roles; validate fields and preserve versions", async () => {
  const env = await ready();
  assert.equal((await call(env, path("plans"))).status, 401);
  assert.equal((await get(env, "plans", "stranger")).status, 403);
  assert.equal((await get(env, "plans", "admin")).status, 200);
  assert.equal((await put(env, "plans", { ...plan, revision: null, date: "2027-02-30" }))
    .status, 400);
  const add = await put(env, "plans", { ...plan, revision: null });
  assert.equal(add.status, 200);
  const { items, revision } = add.body.plans;
  assert.equal(items[0].createdBy, "longlong");
  assert.equal(items[0].done, false);
  assert.deepEqual((await get(env, "plans", "jingjing")).body.plans.items, items);
  assert.equal((await put(env, "plans", { ...plan, revision: null })).status, 409);
  const edit = await put(env, "plans", { ...plan, action: "edit", id: items[0].id,
    title: "一起看晚霞", revision }, "jingjing");
  assert.equal(edit.body.plans.items[0].title, "一起看晚霞");
  const toggle = await put(env, "plans", { action: "toggle", id: items[0].id, done: true,
    revision: edit.body.plans.revision });
  assert.ok(toggle.body.plans.items[0].completedAt);
  const remove = await put(env, "plans", { action: "remove", id: items[0].id,
    revision: toggle.body.plans.revision });
  assert.deepEqual(remove.body.plans.items, []);
});

test("plan operations have distinct permissions and atomic guards", async () => {
  const env = await ready();
  mask(env, 1);
  const add = await put(env, "plans", { ...plan, revision: null });
  const { items, revision } = add.body.plans;
  assert.equal((await put(env, "plans", { action: "toggle", id: items[0].id,
    done: true, revision })).status, 403);
  assert.equal((await put(env, "plans", { action: "remove", id: items[0].id, revision }))
    .status, 403);
  mask(env, 2);
  assert.equal((await put(env, "plans", { ...plan, revision })).status, 403);
  env.DB.beforeBatch = () => mask(env, 0);
  assert.equal((await put(env, "plans", { action: "toggle", id: items[0].id,
    done: true, revision })).status, 403);
  assert.equal((await get(env, "plans")).body.plans.items[0].done, false);
});

test("moods are self-authored, scoped to the pair and Beijing day", async () => {
  const env = await ready();
  const start = (await get(env, "mood")).body.mood;
  assert.equal((await get(env, "mood", "admin")).status, 403);
  assert.equal((await call(env, path("mood"))).status, 401);
  const input = { action: "set", day: start.today, mood: "happy", note: "今天很好",
    revision: start.revision, pairVersion: start.pairVersion };
  assert.equal((await put(env, "mood", { ...input, day: "2000-01-01" })).status, 409);
  const saved = await put(env, "mood", { ...input, slot: "jingjing" });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.mood.days[0].own.note, input.note);
  const partner = (await get(env, "mood", "jingjing")).body.mood;
  assert.equal(partner.days[0].other.note, input.note);
  assert.equal(partner.days[0].own, null);
  assert.equal((await put(env, "mood", input)).status, 409);
  const reply = await put(env, "mood", { ...input, mood: "calm", note: "",
    revision: partner.revision }, "jingjing");
  assert.equal(reply.status, 200);
  const clear = await put(env, "mood", { ...input, action: "clear",
    revision: saved.body.mood.revision });
  assert.equal(clear.body.mood.days[0].own, null);
  assert.equal(clear.body.mood.days[0].other.mood, "calm");
  env.DB.database.prepare("UPDATE access_users SET subject=?,email=? WHERE slot='jingjing'")
    .run(people.stranger.id, people.stranger.email);
  const rebound = (await get(env, "mood")).body.mood;
  assert.ok(rebound.days.every(day => !day.own && !day.other));
  assert.notEqual(rebound.pairVersion, input.pairVersion);
  assert.equal((await put(env, "mood", { ...input, revision: rebound.revision })).status, 409);
});

test("mood writes reject revoked edit permission including a race", async () => {
  const env = await ready();
  const first = (await get(env, "mood")).body.mood;
  const body = { action: "set", day: first.today, mood: "calm",
    pairVersion: first.pairVersion, revision: null };
  mask(env, 1);
  assert.equal((await put(env, "mood", body)).status, 403);
  mask(env, 63);
  env.DB.beforeBatch = () => mask(env, 1);
  assert.equal((await put(env, "mood", body)).status, 403);
});

test("preview upgrades old sandbox, shares plans and independent moods, resets cleanly", () => {
  const data = emptyPreview();
  delete data.plans;
  delete data.moods;
  const now = Date.parse("2026-12-04T15:59:59Z");
  const day = beijingDay(new Date(now));
  const added = preview(data, "plans", "PUT", { ...plan, revision: null }, "longlong", now);
  assert.equal(preview(data, "plans", "GET", {}, "jingjing", now).plans.items.length, 1);
  assert.throws(() => preview(data, "plans", "PUT", { ...plan, revision: null }), { status: 409 });
  assert.ok(added.plans.revision);
  const state = preview(data, "mood", "GET", {}, "longlong", now).mood;
  const input = { action: "set", day, mood: "miss", note: "想你", revision: null,
    pairVersion: state.pairVersion };
  preview(data, "mood", "PUT", input, "longlong", now);
  const partner = preview(data, "mood", "GET", {}, "jingjing", now).mood;
  assert.equal(partner.days[0].other.mood, "miss");
  assert.equal(partner.days[0].own, null);
  const tomorrow = preview(data, "mood", "GET", {}, "jingjing", now + 1000).mood;
  assert.equal(tomorrow.days[0].other, null);
  assert.equal(tomorrow.days[1].other.mood, "miss");
  assert.throws(() => preview(data, "mood", "PUT", input, "jingjing", now + 1000),
    { status: 409 });
  Object.assign(data, emptyPreview());
  assert.equal(preview(data, "plans").plans.items.length, 0);
  assert.ok(preview(data, "mood").mood.days.every(item => !item.own && !item.other));
});
