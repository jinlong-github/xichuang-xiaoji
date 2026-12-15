import test from "node:test";
import assert from "node:assert/strict";
import { dayNumber, dailyChoice, questions, dateIdeas } from "../demo/together-data.js";
import { worldMode } from "../demo/love-world.js";
import { previewPet, previewRitual, previewSignal } from "../demo/preview-companion.js";
import { answerTopic } from "../demo/daily-answer-model.js";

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

test("preview rolls over each pool independently and retains revision across midnight", () => {
  const now = Date.parse("2026-12-03T15:59:59Z");
  const day = dayNumber(now);
  const data = { ritual: { day, question: questions.length - 1, date: dateIdeas.length - 1,
    revision: "previous" } };
  for (const kind of ["question", "date"]) {
    const body = { kind, day, revision: data.ritual.revision };
    const { ritual } = previewRitual(data, "PUT", body, now);
    assert.equal(ritual.question, 0);
    assert.equal(ritual.date, kind === "date" ? 0 : dateIdeas.length - 1);
  }
  const body = { kind: "question", day, revision: data.ritual.revision };
  assert.throws(() => previewRitual(data, "PUT", { ...body, kind: "other" }, now), { status: 400 });
  const { ritual } = previewRitual(data, "PUT", body, now);
  assert.equal(answerTopic(ritual, now).prompt, dailyChoice(questions, day, 1));
  const next = previewRitual(data, "GET", {}, now + 1000).ritual;
  assert.deepEqual(next, { day: day + 1, question: 0, date: 0, revision: ritual.revision });
  assert.equal(answerTopic(ritual, now + 1000).prompt, dailyChoice(questions, next.day));
});

test("preview pet levels, count cap and exact cooldown boundaries match shared rules", () => {
  const now = 60000;
  const slot = "longlong";
  for (const [count, level] of [[1, 1], [2, 2], [9, 3], [19, 4], [999999, 4]]) {
    const data = { pet: { count, lastAt: now - 15000 } };
    const { pet } = previewPet(data, "PUT", { action: "play" }, slot, now);
    assert.equal(pet.level, level);
    assert.equal(pet.count, Math.min(count + 1, 999999));
    assert.equal(pet.readyAt, now + 15000);
    const body = { action: "feed", revision: pet.revision };
    assert.throws(() => previewPet(data, "PUT", body, slot, pet.readyAt - 1), { status: 429 });
  }
  const data = { signals: [{ sentAt: now - 8000 }, null] };
  const send = time => previewSignal(data, "PUT", { kind: "hug" }, slot, time);
  assert.throws(() => send(now - 1), { status: 429 });
  assert.equal(send(now).signal.sent.kind, "hug");
});
