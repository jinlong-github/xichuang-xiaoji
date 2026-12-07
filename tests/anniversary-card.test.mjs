import test from "node:test";
import assert from "node:assert/strict";
import { celebrationSpotlight } from "../demo/date-celebration.js";
import { canCelebrateDate, dateCountdown } from "../demo/date-model.js";

test("only anniversaries on their Beijing occurrence can celebrate", () => {
  const leap = { kind: "anniversary", repeat: "annual", month: 2, day: 29 };
  assert.equal(canCelebrateDate(dateCountdown(leap, "2027-02-28")), true);
  assert.equal(canCelebrateDate(dateCountdown(leap, "2028-02-29")), true);
  assert.equal(canCelebrateDate(dateCountdown(leap, "2028-02-28")), false);
  const once = { kind: "anniversary", repeat: "once", date: "2026-11-22" };
  assert.equal(canCelebrateDate(dateCountdown(once, "2026-11-23")), false);
  assert.equal(canCelebrateDate(dateCountdown(once, once.date)), true);
  assert.equal(canCelebrateDate(dateCountdown({ ...once, kind: "birthday" }, once.date)), false);
  assert.equal(canCelebrateDate(null), false);
});

test("spotlight chooses the newest illustrated memory and Markdown's first usable photo", () => {
  const text = { title: "A recent text memory" };
  const image = { path: "a.jpg", thumbnail: "assets/a-480.jpg" };
  const other = { path: "b.jpg", url: "assets/b.jpg" };
  const picture = { title: "An illustrated memory", assets: [other, image],
    photos: [{ path: "a.jpg" }, { path: "b.jpg" }] };
  assert.deepEqual(celebrationSpotlight([text, picture]), { note: picture, asset: image });
  assert.deepEqual(celebrationSpotlight([text]), { note: text, asset: undefined });
  assert.deepEqual(celebrationSpotlight([]), { note: undefined, asset: undefined });
});
