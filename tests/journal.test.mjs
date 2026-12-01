import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { createMarkdown, findNotes, parseNote } from "../demo/markdown.js";
import { readFolder } from "../demo/note-files.js";
import { archiveNotes } from "../demo/note-archive.js";

const fixture = readFileSync(new URL("../examples/first-memory.md", import.meta.url), "utf8");

function file(path, contents, type = "") {
  const blob = new Blob([contents], { type });
  return Object.assign(blob, { webkitRelativePath: path, name: path.split("/").pop() });
}

function makeNote(title, date, body = "一起走过。") {
  return createMarkdown({ title, date, body });
}

test("existing example preserves both voices, metadata and original UTF-8 (BOM + CRLF)", () => {
  const source = "\uFEFF" + fixture.replaceAll("\n", "\r\n");
  const note = parseNote("2026/walk.md", source);
  assert.equal(note.id, "2026/walk.md");
  assert.equal(note.title, "一把伞的两边");
  assert.equal(note.date, "2026-11-28");
  assert.equal(note.time, "15:40");
  assert.equal(note.place, "纸灯巷口");
  assert.deepEqual(note.tags, ["散步", "小雨", "日常"]);
  assert.match(note.body, /## longlong 的回忆/);
  assert.match(note.body, /## jingjing 的回忆/);
  assert.equal(note.source, source);
});

test("writing and reading quoted metadata preserves punctuation, tags and text", () => {
  const record = {
    title: '“你说”： "走吧" #1',
    date: "2028-02-29",
    place: "A: B",
    tags: ["想法", "你好, 朋友", "single'quote", '她说"是"'],
    body: "## 我记得\n\n灯下有两个影子。\n\n## 你记得\n\n雨停了。\n",
  };
  const note = parseNote("today.md", createMarkdown(record));
  for (const key of Object.keys(record)) {
    if (key === "body") assert.equal(note.body.trimStart(), record.body);
    else assert.deepEqual(note[key], record[key]);
  }
});

test("YAML tags can be written as a list or omitted", () => {
  const text = "---\ntitle: 'Jin''s note'\ndate: 2026-05-01\ntags:\n  - 散步\n  - 春雨\n---\n你好";
  assert.deepEqual(parseNote("a.md", text).tags, ["散步", "春雨"]);
  assert.equal(parseNote("a.md", text).title, "Jin's note");
  const minimal = parseNote("b.md", makeNote("旅行", "2026-04-18"));
  assert.deepEqual(minimal.tags, []);
  assert.equal(minimal.place, "");
});

test("photo references resolve from the note, stay local and do not require a file", () => {
  const body = [
    "![雨](../photos/rain.jpg)",
    '![灯](<../photos/two lights.png> "当晚")',
    "![桌面](nested/desktop.jpeg)",
    "![旧图](../photos/%E9%9B%A8.png)",
    "![外部照片](https://example.org/cloud.jpg)",
    "![其他目录](../../other.jpg)",
    "![绝对路径](/other.jpg)",
    "正文仍可读。",
  ].join("\n");
  const note = parseNote("notes/entry.md", makeNote("雨", "2024-01-01", body));
  assert.deepEqual(note.photos, [
    { path: "photos/rain.jpg", alt: "雨" },
    { path: "photos/two lights.png", alt: "灯" },
    { path: "notes/nested/desktop.jpeg", alt: "桌面" },
    { path: "photos/雨.png", alt: "旧图" },
  ]);
  assert.match(note.body, /正文仍可读/);
});

test("folder import keeps same-date notes and tolerates missing photos", async () => {
  const photo = file("备份/photos/rain.jpg", "virtual photo", "image/jpeg");
  const first = "\uFEFF" + fixture.replaceAll("\n", "\r\n") + "\r\n![雨](../photos/rain.jpg)";
  const another = makeNote("另一篇", "2026-11-28", "河畔长椅");
  const oldest = makeNote("前一天", "2026-11-27");
  const files = [
    file("备份/notes/b.md", another), file("备份/notes/a.md", first),
    file("备份/last.markdown", oldest), file("备份/README.md", "无关文件"),
    file("备份/.git/hidden.md", oldest), photo,
  ];
  const { notes, errors } = await readFolder(files);
  const sorted = findNotes(notes);
  assert.deepEqual(sorted.map(note => note.path), ["notes/a.md", "notes/b.md", "last.markdown"]);
  assert.equal(await sorted[0].assets[0].blob.text(), "virtual photo");
  assert.equal(errors.length, 1);
  assert.match(errors[0], /README\.md/);
  assert.equal(findNotes(notes, "2026-11-28").length, 2);
  for (const term of ["纸灯", "散步", "左肩"]) assert.equal(findNotes(notes, term)[0], sorted[0]);
  const moved = await readFolder(files.slice(0, -1));
  assert.equal(findNotes(moved.notes)[0].assets.length, 0);
  assert.equal(findNotes(moved.notes)[0].source, first);
});

test("reselecting the folder rereads its text and tags", async () => {
  const before = await readFolder([file("小记/a.md", fixture)]);
  assert.equal(findNotes(before.notes, "旅行").length, 0);
  const edited = fixture.replace("tags: [散步, 小雨, 日常]", "tags: [旅行]");
  const after = await readFolder([file("小记/a.md", edited)]);
  assert.equal(findNotes(after.notes, "旅行")[0].source, edited);
});

test("invalid dates, empty drafts and unsupported metadata are reported", () => {
  assert.throws(() => makeNote("标题", "2026-02-29"), /有效日期/);
  assert.throws(() => makeNote("标题", "2026-7-02"), /有效日期/);
  assert.throws(() => makeNote(" ", "2026-04-18"), /标题/);
  assert.throws(() => makeNote("今天", "2026-04-18", "\n"), /正文/);
  assert.throws(() => parseNote("a.md", "一行随笔"), /文件头/);
});

function unzipStored(bytes) {
  const files = [];
  let i = 0;
  while (bytes.readUInt32LE(i) === 0x04034b50) {
    const endName = i + 30 + bytes.readUInt16LE(i + 26);
    const begin = endName + bytes.readUInt16LE(i + 28);
    const end = begin + bytes.readUInt32LE(i + 18);
    const name = bytes.subarray(i + 30, endName).toString("utf8");
    const content = bytes.subarray(begin, end);
    assert.equal(bytes.readUInt32LE(i + 14), crc32(content));
    files.push(file("还原/" + name, content));
    i = end;
  }
  assert.equal(bytes.readUInt32LE(i), 0x02014b50);
  assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50);
  return files;
}

test("ZIP restores exact Markdown and photo bytes, deduplicating shared album files", async () => {
  const markdown = fixture + "\n![旧照](../照片/旧照片.jpeg)";
  const original = new Uint8Array([255, 216, 72, 39, 128, 255, 217]);
  const folder = await readFolder([
    file("根/drafts/a.md", markdown), file("根/drafts/b.md", markdown),
    file("根/照片/旧照片.jpeg", original, "image/jpeg")
  ]);
  const draft = { ...folder.notes[0], id: "draft:example", path: "drafts/a.md" };
  const zip = await archiveNotes([...folder.notes, draft]);
  const files = unzipStored(Buffer.from(await zip.arrayBuffer()));
  assert.equal(files.length, 5);
  const restored = await readFolder(files);
  assert.deepEqual(restored.errors, []);
  assert.equal(restored.notes.length, 3);
  for (const note of restored.notes) {
    assert.equal(note.source, markdown);
    assert.deepEqual(new Uint8Array(await note.assets[0].blob.arrayBuffer()), original);
  }
});

function loose(name, contents, type = "") {
  return Object.assign(new Blob([contents], { type }), { name, webkitRelativePath: "" });
}

test("loose file import pairs one photo and restores its relative path in a ZIP", async () => {
  const source = fixture + "\n![雨](<旅行/rainy day.jpg>)\n";
  const pictures = loose("rainy day.jpg", "original JPEG bytes", "image/jpeg");
  const note = loose("a.md", source);
  const folderMode = await readFolder([note, pictures]);
  assert.deepEqual(folderMode.notes[0].assets, []);
  const { notes, errors } = await readFolder([note, pictures], true);
  assert.deepEqual(errors, []);
  assert.equal(notes[0].assets[0].path, "旅行/rainy day.jpg");
  const zip = await archiveNotes(notes);
  const restored = await readFolder(unzipStored(Buffer.from(await zip.arrayBuffer())));
  assert.equal(restored.notes[0].source, source);
  assert.equal(await restored.notes[0].assets[0].blob.text(), "original JPEG bytes");
});

test("loose import rejects ambiguous references and duplicate filenames", async () => {
  const source = fixture + "\n![春雨](春/rain.jpg)\n![秋雨](秋/rain.jpg)";
  const note = loose("entry.md", source);
  const photo = loose("rain.jpg", "first", "image/jpeg");
  const ambiguous = await readFolder([note, photo], true);
  assert.deepEqual(ambiguous.notes[0].assets, []);
  assert.match(ambiguous.errors[0], /不同路径/);
  const uniqueRef = loose("one.md", fixture + "\n![春雨](春/rain.jpg)");
  const duplicate = await readFolder([uniqueRef, photo, loose("rain.jpg", "other")], true);
  assert.deepEqual(duplicate.notes[0].assets, []);
  assert.match(duplicate.errors[0], /rain\.jpg.*同名/);
  const conflict = await readFolder([note, loose("entry.md", fixture), uniqueRef], true);
  assert.deepEqual(conflict.notes.map(item => item.path), ["one.md"]);
  assert.match(conflict.errors[0], /entry\.md.*同名/);
});
