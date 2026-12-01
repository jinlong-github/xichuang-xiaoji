import assert from "node:assert/strict";
import test from "node:test";
import { parseNote } from "../demo/markdown.js";
import { stageOf, tagsForStage, withoutStageTags } from "../demo/journey-data.js";

test("older notes are readable as daily memories without changing their tags", () => {
  const note = { tags: ["散步", "春雨"] };
  assert.equal(stageOf(note).id, "daily");
  assert.equal(stageOf().id, "daily");
  assert.deepEqual(note.tags, ["散步", "春雨"]);
});

test("stage changes retain ordinary tags and replace all previous stage labels", () => {
  const tags = ["相遇", "散步", "相识", "春雨"];
  assert.deepEqual(tagsForStage(tags, "meet"), ["散步", "春雨", "相见"]);
  assert.deepEqual(withoutStageTags(tags), ["散步", "春雨"]);
  assert.deepEqual(tags, ["相遇", "散步", "相识", "春雨"]);
  assert.throws(() => tagsForStage(tags, "unknown"), /有效的恋爱阶段/);
});

test("stage lookup preserves imported Markdown bytes and uses its first stage tag", () => {
  const source = '\uFEFF---\r\ntitle: 约定\r\ndate: 2026-04-18\r\n'
    + 'tags: [相爱, 旅行, 相识]\r\n---\r\n\r\n## jingjing 的回忆\r\n原文。\r\n';
  const note = parseNote("约定.md", source);
  assert.equal(stageOf(note).id, "love");
  assert.equal(note.source, source);
  assert.deepEqual(note.tags, ["相爱", "旅行", "相识"]);
});
