import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryViews, sameMemoryList } from "../demo/memory-list.js";

test("unchanged revisions skip rendering; hidden views render on visit", () => {
  const calls = [];
  const record = (revision, id = "one") => ({ id, revision });
  const views = createMemoryViews(Object.fromEntries(["home", "album", "planet"].map(name =>
    [name, notes => calls.push([name, notes.map(note => note.revision)])])));
  views.set([record("r1")]);
  views.show("home");
  assert.equal(views.set([record("r1")]), false);
  views.show("home");
  assert.deepEqual(calls, [["home", ["r1"]]]);
  views.show("album");
  views.set([record("r2")]);
  views.show("home");
  views.show("home");
  assert.deepEqual(calls, [["home", ["r1"]], ["album", ["r1"]], ["home", ["r2"]]]);
  views.show("album");
  assert.deepEqual(calls.at(-1), ["album", ["r2"]]);
  assert.equal(calls.some(([name]) => name === "planet"), false);
});

test("access changes clear already rendered hidden private views", () => {
  const calls = [];
  const sample = { id: "sample" };
  const views = createMemoryViews({ home: notes => calls.push(notes),
    album: notes => calls.push(notes) });
  views.set([{ id: "private", revision: "a" }]);
  views.show("home");
  views.show("album");
  views.clear([sample]);
  assert.deepEqual(calls.slice(-2), [[sample], [sample]]);
  assert.equal(views.set([sample]), false);
  assert.equal(sameMemoryList([sample], [{ id: "sample" }]), false);
});
