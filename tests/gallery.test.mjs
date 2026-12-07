import test from "node:test";
import assert from "node:assert/strict";
import { composePhotos } from "../demo/photo-editor.js";
import { albumYears, filterAlbum, orderedAssets, photoCount } from "../demo/gallery-model.js";
import { memoriesForDate } from "../demo/date-memories.js";
import { noteRequirements } from "../demo/journal-permissions.js";
import { archiveNotes } from "../demo/note-archive.js";

const photo = (name = "a.jpg", size = 8) =>
  new File([new Uint8Array(size)], name, { type: "image/jpeg" });

test("multi-photo edits retain objects, use stable paths and enforce request budgets", () => {
  const old = [{ path: "photos/original.jpg", id: "first" }];
  const next = composePhotos(old, new Set(), [photo(), photo()]);
  assert.equal(next[0], old[0]);
  assert.deepEqual(next.map(a => a.path),
    ["photos/original.jpg", "photos/original-2.jpg", "photos/original-3.jpg"]);
  assert.deepEqual(noteRequirements("put", { id: "draft:one", assets: old }, { assets: next }),
    ["notesEdit", "photosManage"]);
  assert.equal(composePhotos(old, new Set([old[0].path]), [])[0], undefined);
  assert.throws(() => composePhotos(old, new Set(), Array.from({ length: 8 }, () => photo())),
    /8 张/);
  assert.throws(() => composePhotos([], new Set(), [photo("a.jpg", 0)]), /8 MiB/);
  assert.throws(() => composePhotos([], new Set(), [photo("a.jpg", 8 * 1024 * 1024 + 1)]),
    /8 MiB/);
  const large = photo("a.jpg", 7 * 1024 * 1024);
  assert.throws(() => composePhotos([], new Set(), [large, large, large]), /18 MiB/);
});

test("album groups by memory, orders photos and filters the full visible collection", () => {
  const a = { path: "a.jpg", blob: photo() }, b = { path: "b.jpg", blob: photo() };
  const note = { title: "海边", date: "2026-12-01", place: "Qingdao", tags: ["旅行"],
    body: "First journey", photos: [{ path: "a.jpg" }, { path: "b.jpg" }], assets: [b, a] };
  const sample = { date: "2025-01-01", title: "Sample", photo: "x", voices: ["story"] };
  const text = { date: "2026-01-01", title: "Text" };
  assert.deepEqual(orderedAssets(note), [a, b]);
  assert.equal(photoCount(note), 2);
  assert.deepEqual(albumYears([note, sample, text]), ["2026", "2025"]);
  assert.deepEqual(filterAlbum([note, sample, text], { query: "qingdao" }), [note]);
  assert.deepEqual(filterAlbum([note, sample, text], { query: "旅行", year: "2026" }), [note]);
  assert.deepEqual(filterAlbum([note, sample, text], { source: "personal" }), [note]);
  assert.deepEqual(filterAlbum([note, sample, text], { source: "sample" }), [sample]);
});

test("annual memories follow leap-day rules and exclude samples and future dates", () => {
  const entries = ["2028-02-29", "2027-02-28", "2024-02-29", "2024-02-28", "2023-02-28"]
    .map(date => ({ date, id: date }));
  entries.push({ date: "2024-02-29", voices: ["sample"] });
  const annual = { id: "leap", repeat: "annual", month: 2, day: 29 };
  assert.deepEqual(memoriesForDate(entries, annual, "2027-12-01").map(n => n.id),
    ["2027-02-28", "2024-02-29", "2023-02-28"]);
  const once = { repeat: "once", date: "2024-02-29" };
  assert.deepEqual(memoriesForDate(entries, once, "2027-12-01").map(n => n.id), ["2024-02-29"]);
});

test("multi-photo export keeps each original byte sequence and relative path", async () => {
  const assets = [
    { path: "photos/a.jpg", blob: new Blob(["ORIGINAL-A"]) },
    { path: "photos/b.jpg", blob: new Blob(["ORIGINAL-B"]) }
  ];
  const archive = await archiveNotes([{ id: "draft:one", path: "note.md",
    source: "![a](photos/a.jpg)\n![b](photos/b.jpg)", assets }]);
  const bytes = new Uint8Array(await archive.arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  for (const value of ["drafts/one/photos/a.jpg", "drafts/one/photos/b.jpg",
    "ORIGINAL-A", "ORIGINAL-B", "drafts/one/note.md"]) assert.ok(text.includes(value));
});
