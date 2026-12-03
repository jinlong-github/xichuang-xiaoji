import test from "node:test";
import assert from "node:assert/strict";
import { timelineMonths } from "../demo/timeline-model.js";
import { pageArt } from "../demo/page-art.js";

const entries = [
  { id: "a", date: "2026-11-22", time: "22:20" },
  { id: "b", date: "2026-11-23", time: "09:00" },
  { id: "c", date: "2026-11-23", time: "18:00" },
  { id: "d", date: "2026-12-01", time: "08:00" },
  { id: "e", date: "2026-12-02", time: "08:00" },
  { id: "f", date: "2027-01-01" }
];

test("timeline groups adjacent months and alternates continuously across months", () => {
  const months = timelineMonths(entries);
  assert.deepEqual(months.map(group => group.month), ["2026-11", "2026-12", "2027-01"]);
  assert.deepEqual(months.map(group => group.events.length), [3, 2, 1]);
  const events = months.flatMap(group => group.events);
  assert.deepEqual(events.map(event => event.note), entries);
  assert.deepEqual(events.map(event => event.number), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(events.map(event => event.side),
    ["left", "right", "left", "right", "left", "right"]);
});

test("reverse ordering preserves times, months, identities and event numbering", () => {
  const reversed = entries.toReversed();
  const months = timelineMonths(reversed);
  const events = months.flatMap(group => group.events);
  assert.deepEqual(months.map(group => group.month), ["2027-01", "2026-12", "2026-11"]);
  assert.deepEqual(events.map(event => event.note), reversed);
  assert.equal(events[0].side, "left");
  assert.equal(events[1].side, "right");
  assert.equal(events[5].number, 6);
  assert.equal(entries[0].id, "a");
});

test("filtered and empty timelines have no phantom events or gaps in numbering", () => {
  assert.deepEqual(timelineMonths([]), []);
  const selected = [entries[1], entries[3], entries[5]];
  const events = timelineMonths(selected).flatMap(group => group.events);
  assert.deepEqual(events.map(event => event.number), [1, 2, 3]);
  assert.deepEqual(events.map(event => event.note.id), ["b", "d", "f"]);
  assert.deepEqual(events.map(event => event.side), ["left", "right", "left"]);
});

test("each chapter has a distinct decorative vector that uses shared theme tokens", () => {
  const kinds = ["album", "planet", "day", "game", "room", "desk", "account"];
  const illustrations = kinds.map(pageArt);
  assert.equal(new Set(illustrations).size, kinds.length);
  for (const svg of illustrations) {
    assert.match(svg, /<svg class="page-art" viewBox="0 0 200 124"/);
    assert.match(svg, /aria-hidden="true"/);
    assert.match(svg, /focusable="false"/);
    assert.match(svg, /var\(--accent\)/);
    assert.doesNotMatch(svg, /<image\b|<script\b|https?:\/\/[^"]+\.(png|jpg)/);
  }
  assert.equal(pageArt("unknown"), "");
});
