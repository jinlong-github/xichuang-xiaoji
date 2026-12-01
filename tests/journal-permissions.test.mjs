import assert from "node:assert/strict";
import test from "node:test";
import { canNoteAction, noteRequirements } from "../demo/journal-permissions.js";

const saved = { id: "draft:one", published: false, assets: [] };

test("note operations require only the permissions for what actually changes", () => {
  const fresh = { published: false, assets: [] };
  assert.deepEqual(noteRequirements("put", null, fresh), ["notesCreate"]);
  assert.deepEqual(noteRequirements("put", saved, saved), ["notesEdit"]);
  assert.deepEqual(noteRequirements("delete", saved), ["notesDelete"]);
  assert.equal(canNoteAction("put", saved, saved, key => key === "notesEdit"), true);
});

test("deleting a public photo note combines delete, photos and publishing permissions", () => {
  const note = { ...saved, published: true, assets: [{ id: "picture", path: "photo.jpg" }] };
  assert.deepEqual(noteRequirements("delete", note),
    ["notesDelete", "photosManage", "notesPublish"]);
  for (const revoked of ["notesDelete", "photosManage", "notesPublish"]) {
    assert.equal(canNoteAction("delete", note, note, key => key !== revoked), false);
  }
  assert.equal(canNoteAction("delete", note, note, () => true), true);
});

test("text edits preserve attached photos but replacement and removal require photo rights", () => {
  const note = { ...saved, assets: [{ id: "picture", path: "photo.jpg" }] };
  const editOnly = key => key === "notesEdit";
  assert.equal(canNoteAction("put", note, { ...note, title: "晚安" }, editOnly), true);
  assert.equal(canNoteAction("put", note, { ...note, assets: [] }, editOnly), false);
  const replacement = { ...note, assets: [{ path: "photo.jpg", blob: new Blob(["photo"]) }] };
  assert.equal(canNoteAction("put", note, replacement, editOnly), false);
});

test("editing public content, publishing and withdrawal all need publishing rights", () => {
  const published = { ...saved, published: true };
  const noPublish = key => key !== "notesPublish";
  assert.equal(canNoteAction("put", published, published, noPublish), false);
  assert.equal(canNoteAction("put", published, saved, noPublish), false);
  assert.equal(canNoteAction("put", saved, published, noPublish), false);
  assert.equal(canNoteAction("put", null, { ...published, id: undefined }, noPublish), false);
  assert.equal(canNoteAction("put", saved, saved, noPublish), true);
});
