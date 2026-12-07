import test from "node:test";
import assert from "node:assert/strict";
import { memoryPage, memoryPageSize } from "../demo/pagination.js";
import { timelineMonths } from "../demo/timeline-model.js";

test("large memory collections render bounded pages without omissions", () => {
  const all = Array.from({ length: 10003 }, (_, id) => ({ id }));
  const first = memoryPage(all);
  assert.equal(first.items.length, memoryPageSize);
  assert.equal(first.pages, Math.ceil(all.length / memoryPageSize));
  const collected = Array.from({ length: first.pages }, (_, page) => memoryPage(all, page).items);
  assert.deepEqual(collected.flat(), all);
  assert.equal(memoryPage(all, -10).page, 0);
  assert.equal(memoryPage(all, 100000).page, first.pages - 1);
  assert.deepEqual(memoryPage([], 8), { items: [], page: 0, pages: 1, start: 0, total: 0 });
});

test("timeline numbering and sides continue across page boundaries", () => {
  const notes = [{ date: "2026-12-07" }, { date: "2026-12-06" }];
  const [month] = timelineMonths(notes, 25);
  assert.deepEqual(month.events.map(({ number, side }) => [number, side]),
    [[26, "right"], [27, "left"]]);
});
