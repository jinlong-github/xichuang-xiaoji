import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import game from "../miniprogram/lib/game.js";
import calendar from "../miniprogram/lib/calendar.js";
import { multipart, maxPayload } from "../miniprogram/lib/multipart.js";
import { parseNote, createMarkdown } from "../miniprogram/lib/shared/markdown.js";

const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");

test("developer tools and tab pages are importable, with native view bindings", async () => {
  const config = JSON.parse(await read("project.config.json"));
  const app = JSON.parse(await read("miniprogram/app.json"));
  assert.equal(config.compileType, "miniprogram");
  for (const tab of app.tabBar.list) assert.ok(app.pages.includes(tab.pagePath));
  for (const page of app.pages) {
    const prefix = config.miniprogramRoot + page;
    const view = await read(prefix + ".wxml");
    const source = await read(prefix + ".js");
    assert.match(source, /\bPage\(/);
    for (const [, handler] of view.matchAll(/bind\w+="(\w+)"/g)) {
      assert.match(source, new RegExp("\\b" + handler + "\\("));
    }
  }
});

test("native build keeps common Web business logic in sync", () => {
  execFileSync(process.execPath, ["scripts/prepare-miniprogram.mjs", "--check"], { cwd: root });
});

test("UTF-8 multipart sends private notes and photo bytes to the existing parser", async () => {
  const source = createMarkdown({ title: "西窗 🌿", date: "2026-01-02", place: "海边", tags: [],
    body: "留下一张照片。\n![](photo.png)" });
  const note = { source, path: "entry.md", published: false,
    assets: [{ path: "photo.png", field: "photo0" }], revision: null };
  const bytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const file = { field: "photo0", extension: "png", type: "image/png", buffer: bytes.buffer };
  const form = multipart(note, [file], "example-boundary");
  const response = new Response(form.data, { headers: { "content-type": form.type } });
  const parsed = await response.formData();
  assert.deepEqual(JSON.parse(parsed.get("note")), note);
  assert.deepEqual(new Uint8Array(await parsed.get("photo0").arrayBuffer()), bytes);
  assert.equal(parseNote("entry.md", source).photos[0].path, "photo.png");
  assert.throws(() => multipart(note, [{ ...file, buffer: new ArrayBuffer(maxPayload) }],
    "example-boundary"), /最多 7 MiB/);
});

test("native board reuses Gomoku win rules and masks unturned Junqi pieces", () => {
  let state = game.start("gomoku");
  for (const index of [0, 15, 1, 16, 2, 17, 3, 18, 4]) {
    state = game.apply("gomoku", state, game.action("gomoku", state, -1, index)).state;
  }
  assert.equal(game.summary("gomoku", state), "黑棋获胜");
  assert.equal(game.boardView("gomoku", state).filter(cell => cell.line).length, 5);
  const junqi = game.start("junqi");
  assert.ok(game.boardView("junqi", junqi).every(cell => cell.style === "hidden"));
  const flip = game.apply("junqi", junqi, game.action("junqi", junqi, -1, 0));
  assert.ok(flip.state.board[0].faceUp);
});

test("calendar marks selected date and recurring leap-day occurrences", () => {
  const item = { id: "ann", name: "纪念日", kind: "anniversary",
    month: 2, day: 29, repeat: "annual" };
  const plan = { id: "p", date: "2025-02-28" };
  const view = calendar.view("2025-02", plan.date, [plan], [item]);
  assert.deepEqual(view.dayPlans, [plan]);
  assert.ok(view.calendar.find(cell => cell.day === plan.date).hasItems);
  assert.equal(calendar.editDate(item, 2025).date, "2000-02-29");
});
