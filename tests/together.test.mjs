import test from "node:test";
import assert from "node:assert/strict";
import { dayNumber, dailyChoice } from "../demo/together.js";
import { worldMode } from "../demo/love-world.js";
import { questions, dateIdeas } from "../demo/together-data.js";

test("Beijing midnight changes the day without depending on the device time zone", () => {
  const before = Date.parse("2026-12-03T15:59:59Z");
  const after = Date.parse("2026-12-03T16:00:00Z");
  assert.equal(dayNumber(after), dayNumber(before) + 1);
  assert.equal(dayNumber(after), dayNumber(Date.parse("2026-12-04T00:00:00+08:00")));
});

test("daily cards are deterministic, advance, and exhaust the pool before repeating", () => {
  for (const pool of [questions, dateIdeas]) {
    const day = 20790;
    assert.deepEqual(dailyChoice(pool, day), dailyChoice(pool, day, 0));
    assert.notDeepEqual(dailyChoice(pool, day), dailyChoice(pool, day + 1));
    const items = Array.from({ length: pool.length }, (_, i) => dailyChoice(pool, day, i));
    assert.equal(new Set(items).size, pool.length);
    assert.deepEqual(dailyChoice(pool, day, pool.length), dailyChoice(pool, day));
    assert.ok(items.every(item => item.length === 2 && item.every(text => text.length > 0)));
  }
  assert.equal(dailyChoice([], 0), undefined);
  assert.equal(dailyChoice(questions, -1), questions.at(-1));
});

test("room lighting defaults to Beijing daytime from 06:00 to 17:59", () => {
  assert.equal(worldMode(Date.parse("2026-12-03T21:59:59Z")), "night");
  assert.equal(worldMode(Date.parse("2026-12-03T22:00:00Z")), "day");
  assert.equal(worldMode(Date.parse("2026-12-04T09:59:59Z")), "day");
  assert.equal(worldMode(Date.parse("2026-12-04T10:00:00Z")), "night");
});
