import assert from "node:assert/strict";
import test from "node:test";
import { changeConsent, newConsent, searchable, shared } from "../demo/room.js";

test("a single person cannot share a note or permit indexing", () => {
  const state = newConsent();
  changeConsent(state, 0, "share", true);
  changeConsent(state, 0, "ai", true);
  assert.equal(shared(state), false);
  assert.deepEqual(state.ai, [false, false]);
});

test("sharing and indexing need separate bilateral consent; either person can withdraw", () => {
  const state = newConsent();
  for (const actor of [0, 1]) changeConsent(state, actor, "share", true);
  assert.equal(shared(state), true);
  assert.equal(searchable(state), false);
  for (const actor of [1, 0]) changeConsent(state, actor, "ai", true);
  assert.equal(searchable(state), true);
  changeConsent(state, 0, "ai", false);
  assert.equal(shared(state), true);
  assert.equal(searchable(state), false);
  changeConsent(state, 1, "share", false);
  assert.equal(shared(state), false);
  changeConsent(state, 1, "share", true);
  assert.deepEqual(state.ai, [false, false]);
});
