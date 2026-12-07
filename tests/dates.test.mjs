import test from "node:test";
import assert from "node:assert/strict";
import { call, claim, fixture, member } from "./access-fixtures.mjs";
import { annualTarget, dateCountdown, orderedDates, encounterDates } from "../demo/date-model.js";
import { changeDates, dateLimit, dateView, validMonthDay } from "../demo/date-model.js";
import { dispatchPreview } from "../demo/preview-api.js";
import { emptyPreview } from "../demo/preview-store.js";

const path = "/api/room/dates";
const annual = { action: "add", name: "她的生日", kind: "birthday", repeat: "annual",
  month: 2, day: 29 };
const once = { action: "add", name: "下一次见面", kind: "reunion", repeat: "once",
  date: "2027-01-01" };
const get = (env, user = "longlong") => call(env, path, { user });
const put = (env, body, user = "longlong") => call(env, path, { user, method: "PUT", body });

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

test("annual recurrence observes leap day, year rollover and today", () => {
  assert.equal(validMonthDay(2, 29), true);
  for (const [month, day] of [[2, 30], [4, 31], [13, 1], [1, 0], ["2", 29]]) {
    assert.equal(validMonthDay(month, day), false);
  }
  assert.equal(annualTarget(2, 29, "2027-02-28"), "2027-02-28");
  assert.equal(annualTarget(2, 29, "2027-03-01"), "2028-02-29");
  assert.equal(annualTarget(1, 1, "2026-12-31"), "2027-01-01");
  assert.equal(dateCountdown(once, "2026-12-31").days, 1);
  assert.equal(dateCountdown(once, "2027-01-01").days, 0);
  assert.equal(dateCountdown(once, "2027-01-03").days, -2);
});

test("Beijing midnight and automatic milestones have no fabricated dates", () => {
  const blank = { value: null, revision: null };
  const before = dateView(blank, Date.parse("2026-12-04T15:59:59.999Z"));
  const after = dateView(blank, Date.parse("2026-12-04T16:00:00.000Z"));
  assert.equal(before.today, "2026-12-04");
  assert.equal(after.today, "2026-12-05");
  const [first, marker] = encounterDates("2027-01-01", "2026-12-01");
  assert.equal(first.month, 12);
  assert.equal(first.day, 1);
  assert.equal(marker.date, "2027-01-20");
  assert.equal(dateCountdown(marker, "2027-01-01").days, 19);
  const sameDay = encounterDates("2026-12-31", "2026-12-01")[1];
  assert.equal(sameDay.date, "2026-12-31");
});

test("date mutations validate categories and bounded storage; order past dates last", () => {
  const a = changeDates([], annual, "a");
  const b = changeDates(a, once, "b");
  assert.throws(() => changeDates(b, { ...annual, kind: "bad" }, "c"), { status: 400 });
  assert.throws(() => changeDates(b, { ...once, date: "2027-02-29" }, "c"), { status: 400 });
  const full = Array.from({ length: dateLimit }, (_, i) => ({ ...a[0], id: String(i) }));
  assert.throws(() => changeDates(full, once, "c"), { status: 409 });
  assert.deepEqual(orderedDates(b, "2027-01-03").map(item => item.id), ["a", "b"]);
  assert.throws(() => changeDates(b, { action: "remove", id: "missing" }), { status: 409 });
});

test("private dates share across members without changing legacy public anniversary", async () => {
  const env = await ready();
  const legacy = { name: "旧公开纪念日", month: 11, day: 22 };
  assert.equal((await call(env, "/api/anniversary", { user: "longlong", method: "PUT",
    body: { value: legacy, revision: null } })).status, 200);
  assert.equal((await call(env, path)).status, 401);
  assert.equal((await get(env, "stranger")).status, 403);
  assert.deepEqual((await get(env)).body.dates.items, []);
  const first = await put(env, { ...annual, revision: null });
  assert.equal(first.status, 200);
  const { items, revision } = first.body.dates;
  assert.deepEqual((await get(env, "jingjing")).body.dates.items, items);
  assert.deepEqual((await get(env, "admin")).body.dates.items, items);
  assert.deepEqual((await call(env, "/api/anniversary")).body.value, legacy);
  assert.equal((await put(env, { ...once, revision: null })).status, 409);
  const add = await put(env, { ...once, revision }, "jingjing");
  assert.equal(add.body.dates.items.length, 2);
  const edit = await put(env, { ...once, action: "edit", id: items[0].id,
    name: "更改日期", revision: add.body.dates.revision });
  assert.equal(edit.body.dates.items[0].repeat, "once");
  assert.equal(Object.hasOwn(edit.body.dates.items[0], "month"), false);
  const remove = await put(env, { action: "remove", id: items[0].id,
    revision: edit.body.dates.revision });
  assert.equal(remove.body.dates.items.length, 1);
});

test("anniversary permission and concurrent updates are atomic", async () => {
  const env = await ready();
  assert.equal((await put(env, annual)).status, 400);
  mask(env, 47);
  assert.equal((await get(env)).status, 200);
  assert.equal((await put(env, { ...annual, revision: null })).status, 403);
  mask(env, 63);
  env.DB.beforeBatch = () => mask(env, 47);
  assert.equal((await put(env, { ...annual, revision: null })).status, 403);
  assert.deepEqual((await get(env)).body.dates.items, []);
  mask(env, 63);
  const results = await Promise.all([put(env, { ...annual, revision: null }),
    put(env, { ...once, revision: null }, "jingjing")]);
  assert.deepEqual(results.map(item => item.status).sort(), [200, 409]);
  assert.equal((await get(env)).body.dates.items.length, 1);
});

test("old local sandbox upgrades without losing existing anniversary or plans", () => {
  const data = emptyPreview();
  delete data.dates;
  const call = (method, input = {}, slot = "longlong") =>
    dispatchPreview(data, path, method, input, slot, Date.parse("2026-12-04T12:00:00Z"));
  data.anniversary.value = { name: "旧纪念日", month: 1, day: 1 };
  assert.deepEqual(call("GET").dates.items, []);
  const saved = call("PUT", { ...annual, revision: null }).dates;
  assert.deepEqual(call("GET", {}, "jingjing").dates.items, saved.items);
  assert.throws(() => call("PUT", { ...once, revision: null }), { status: 409 });
  assert.equal(data.anniversary.value.name, "旧纪念日");
  assert.deepEqual(data.plans.value.items, []);
  Object.assign(data, emptyPreview());
  assert.deepEqual(call("GET").dates.items, []);
});
