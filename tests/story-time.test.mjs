import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encounterAt } from "../demo/participants.js";
import { storyMoment, beijingDay, encounterAnniversary } from "../demo/story-time.js";
import { notes } from "../demo/sample-data.js";
import { createMarkdown, findNotes, parseNote } from "../demo/markdown.js";
import { stageOf } from "../demo/journey-data.js";

test("simulated memories progress from the encounter through daily life", () => {
  const ids = ["hello", "closer", "first-date", "together", "rain", "tea", "train", "strawberry"];
  const chronological = findNotes([...notes].reverse()).reverse();
  assert.deepEqual(chronological.map(note => note.id), ids);
  assert.deepEqual(chronological.map(note => stageOf(note).id),
    ["encounter", "know", "meet", "love", "daily", "daily", "daily", "daily"]);
  assert.equal(chronological[0].occurredAt, encounterAt);
  const publishedDay = Date.parse("2026-12-01T00:00:00+08:00");
  for (const [index, note] of chronological.entries()) {
    assert.equal(note.occurredAt, note.date + "T" + note.time + ":00+08:00");
    assert.ok(Date.parse(note.occurredAt) < publishedDay);
    if (index) assert.ok(note.occurredAt > chronological[index - 1].occurredAt);
  }
  assert.ok(storyMoment("room").occurredAt > chronological.at(-1).occurredAt);
  assert.deepEqual(encounterAnniversary, {name: "相遇纪念日", month: 11, day: 22});
});

test("rainy walk precedes tea on the same day regardless of input order", () => {
  const rain = notes.find(note => note.id === "rain");
  const tea = notes.find(note => note.id === "tea");
  assert.equal(rain.date, tea.date);
  for (const input of [[rain, tea], [tea, rain]]) {
    assert.deepEqual(findNotes(input).map(note => note.id), ["tea", "rain"]);
    assert.deepEqual(findNotes(input, "15:40").map(note => note.id), ["rain"]);
  }
  const legacy = {...rain, id: "legacy"};
  delete legacy.time;
  assert.equal(findNotes([legacy, tea]).at(-1).id, "legacy");
});

test("relative moments cross years and keep Beijing civil dates", () => {
  const laterStart = "2026-12-29T22:10:00+08:00";
  const shift = Date.parse(laterStart) - Date.parse(encounterAt);
  for (const id of [...notes.map(note => note.id), "room"]) {
    const moved = storyMoment(id, laterStart);
    assert.equal(Date.parse(moved.occurredAt) - Date.parse(storyMoment(id).occurredAt), shift);
  }
  assert.equal(beijingDay(new Date("2026-11-21T15:59:59Z")), "2026-11-21");
  assert.equal(beijingDay(new Date("2026-11-21T16:00:00Z")), "2026-11-22");
  assert.equal(beijingDay(new Date("2026-11-22T10:20:00+08:00")), "2026-11-22");
  assert.throws(() => storyMoment("unknown"), /未知/);
});

test("the downloadable example preserves its simulated time and validates optional times", () => {
  const source = readFileSync(new URL("../examples/first-memory.md", import.meta.url), "utf8");
  const parsed = parseNote("first-memory.md", source);
  const rain = notes.find(note => note.id === "rain");
  assert.equal(parsed.date, rain.date);
  assert.equal(parsed.time, rain.time);
  assert.deepEqual(parsed.tags, rain.tags);
  assert.equal(parsed.source, source);
  assert.equal(parseNote("round-trip.md", createMarkdown(parsed)).time, rain.time);
  for (const time of ["24:00", "12:60", "9:05"]) {
    assert.throws(() => createMarkdown({...parsed, time}), /有效时间/);
  }
});
