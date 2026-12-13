import assert from "node:assert/strict";
import test from "node:test";
import { timelineIndex } from "../demo/timeline-index.js";
import { committedSearch } from "../demo/search-input.js";

const first = { id: "a", date: "2025-01-01", title: "你好", tags: ["相遇"], photo: "sample",
  voices: ["第一次聊天"], time: "11:00" };
const second = { id: "b", date: "2026-03-01", title: "日记", tags: [], body: "Coffee" };
const third = { ...second, id: "c", time: "14:20", assets: [{}] };

test("timeline combines filters before paging and keeps chapter order independent", () => {
  const index = timelineIndex([second, first, third]);
  assert.deepEqual(index.years, ["2026", "2025"]);
  assert.deepEqual(index.search({ order: "oldest" }), [first, second, third]);
  assert.deepEqual(index.chapter("daily"), [third, second]);
  assert.deepEqual(index.search({ year: "2026", media: "text" }), [second]);
  assert.deepEqual(index.search({ stage: "daily", media: "photos", query: "ＣＯＦＦＥＥ" }), [third]);
  assert.deepEqual(index.search({ stage: "encounter", year: "2026" }), []);
  assert.deepEqual(index.search({ query: "14:20" }), [third]);
  assert.deepEqual(timelineIndex([]).search(), []);
});

test("sample translation is lazy and subsequent queries reuse normalized fields", () => {
  let calls = 0;
  const index = timelineIndex([first, second], value => {
    calls++;
    return value === "你好" ? "Hello" : value;
  });
  index.search({ query: "coffee", media: "text" });
  assert.equal(calls, 0);
  const result = index.search({ query: "hello" });
  assert.deepEqual(result, [first]);
  assert.equal(index.search({ query: " ＨＥＬＬＯ " }), result);
  const initial = calls;
  assert.deepEqual(index.search({ query: "聊天" }), [first]);
  assert.equal(calls, initial);
});

test("input commits once per composition and ignores equivalent queries", () => {
  const input = new EventTarget();
  input.value = "";
  const commits = [];
  const read = committedSearch(input, () => commits.push(read()));
  input.dispatchEvent(new Event("compositionstart"));
  input.value = "ni";
  input.dispatchEvent(new Event("input"));
  assert.equal(read(), "");
  input.value = "你";
  input.dispatchEvent(new Event("compositionend"));
  input.value = " 你 ";
  input.dispatchEvent(new Event("input"));
  assert.deepEqual(commits, ["你"]);
});
