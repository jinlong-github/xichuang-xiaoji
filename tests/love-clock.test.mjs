import test from "node:test";
import assert from "node:assert/strict";
import { elapsedTogether } from "../demo/love-clock.js";
import { encounterAt } from "../demo/participants.js";

const start = Date.parse(encounterAt);
const zero = { days: 0, hours: 0, minutes: 0, seconds: 0 };

test("the clock starts at the configured encounter and never becomes negative", () => {
  assert.deepEqual(elapsedTogether(encounterAt, start), zero);
  assert.deepEqual(elapsedTogether(encounterAt, start - 1000), zero);
  assert.deepEqual(elapsedTogether(encounterAt, start + 999), zero);
});

test("elapsed units carry at exact second, minute, hour and day boundaries", () => {
  const cases = [
    [1000, { ...zero, seconds: 1 }],
    [60000, { ...zero, minutes: 1 }],
    [3600000, { ...zero, hours: 1 }],
    [86400000, { ...zero, days: 1 }],
    [2 * 86400000 + 3 * 3600000 + 4 * 60000 + 5000,
      { days: 2, hours: 3, minutes: 4, seconds: 5 }]
  ];
  for (const [delta, expected] of cases) {
    assert.deepEqual(elapsedTogether(encounterAt, start + delta), expected);
  }
});

test("equivalent time-zone representations produce identical durations", () => {
  const end = start + 90061000;
  assert.deepEqual(elapsedTogether(encounterAt, end),
    elapsedTogether(new Date(start).toISOString(), end));
  assert.deepEqual(elapsedTogether(start, end), { days: 1, hours: 1, minutes: 1, seconds: 1 });
});

test("invalid dates return a fallback rather than NaN", () => {
  assert.equal(elapsedTogether("not a timestamp", start), null);
  assert.equal(elapsedTogether(encounterAt, Infinity), null);
});
