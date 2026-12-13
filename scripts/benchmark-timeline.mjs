import assert from "node:assert/strict";
import { findNotes } from "../demo/markdown.js";
import { timelineIndex } from "../demo/timeline-index.js";

const notes = Array.from({ length: 10000 }, (_, i) => ({
  id: String(i), date: "2026-01-" + String(1 + i % 28).padStart(2, "0"),
  title: "旅行 " + i, place: "上海", tags: ["日常"], body: "一起散步。".repeat(20)
}));

function measure(run) {
  const samples = [];
  for (let i = 0; i < 21; i++) {
    const start = performance.now();
    run(i);
    samples.push(performance.now() - start);
  }
  return samples.sort((a, b) => a - b)[10].toFixed(2);
}

const start = performance.now();
const index = timelineIndex(notes);
const built = performance.now();
const items = index.search({ query: "旅行" });
const searched = performance.now();
assert.deepEqual(items, findNotes(notes, "旅行"));
const term = i => i % 2 ? "散步" : "旅行";
console.table({
  build: (built - start).toFixed(2),
  firstSearch: (searched - built).toFixed(2),
  previousMedian: measure(i => findNotes(notes, term(i))),
  indexedMedian: measure(i => index.search({ query: term(i) })),
  cachedMedian: measure(() => index.search({ query: "旅行" }))
});
