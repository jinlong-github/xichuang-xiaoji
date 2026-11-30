import test from "node:test";
import assert from "node:assert/strict";
import { createMarkdown, pictureParts } from "../demo/markdown.js";
import { localPhotoBlob, readFolder } from "../demo/note-files.js";

function file(path, data, type = "") {
  return Object.assign(new Blob([data], { type }), {
    name: path.split("/").pop(), webkitRelativePath: path
  });
}

test("picker photos preserve bytes and normalize absent or generic MIME types", async () => {
  for (const type of ["", "application/octet-stream", "image/jpeg"]) {
    const bytes = Uint8Array.of(255, 216, 0, 130, 255, 217);
    const photo = file("IMG_0005.JPG", bytes, type);
    const blob = localPhotoBlob(photo);
    assert.equal(blob.type, "image/jpeg");
    assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
  }
  assert.equal(localPhotoBlob(file("image.png", "data", "image/gif")), null);
  assert.equal(localPhotoBlob(file("image.heic", "data", "application/octet-stream")), null);
});

test("photo links retain balanced and escaped parentheses, titles and source offsets", () => {
  const links = [
    '![合照](photos/合照(1).jpg "那天")',
    String.raw`![灯](photos/灯\(2\).png)`,
    "![山](photos/(山(三)).webp)",
    "![路](<photos/路 (4).jpeg>)"
  ];
  const text = "之前 " + links.join(" 之后 ") + "。";
  const parts = pictureParts(text);
  assert.deepEqual(parts.map(p => text.slice(p.start, p.end)), links);
  assert.deepEqual(parts.map(p => p.ref), [
    "photos/合照(1).jpg", "photos/灯(2).png", "photos/(山(三)).webp", "photos/路 (4).jpeg"
  ]);
  const malformed = "![未闭合](a(b.jpg) 还有 ![之后](c.jpg)";
  assert.deepEqual(pictureParts(malformed).map(p => p.ref), ["c.jpg"]);
});

test("folder and loose imports share photo bytes and keep repeated references", async () => {
  const photo = file("纪念册/照片/合照(1).jpg", "photo bytes", "application/octet-stream");
  const body = "![那天](照片/合照(1).jpg)\n![还是那天](照片/合照(1).jpg)";
  const source = createMarkdown({ title: "那天", date: "2026-11-30", body });
  const files = [file("纪念册/a.md", source), file("纪念册/b.md", source), photo];
  for (const loose of [false, true]) {
    if (loose) files.forEach(f => { f.webkitRelativePath = ""; });
    const { notes, errors } = await readFolder(files, loose);
    assert.deepEqual(errors, []);
    assert.equal(notes.length, 2);
    for (const note of notes) {
      assert.equal(note.source, source);
      assert.equal(note.photos.length, 2);
      assert.equal(note.assets.length, 1);
      assert.equal(note.assets[0].path, "照片/合照(1).jpg");
    }
    const blob = notes[0].assets[0].blob;
    assert.equal(blob.type, "image/jpeg");
    assert.equal(await blob.text(), "photo bytes");
    assert.equal(notes[1].assets[0].blob, blob);
  }
});
