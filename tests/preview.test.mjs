import test from "node:test";
import assert from "node:assert/strict";
import { dispatchPreview } from "../demo/preview-api.js";
import { emptyPreview } from "../demo/preview-store.js";
import { previewMode, previewSlot, selectPreviewSlot } from "../demo/preview-mode.js";
import { createMarkdown } from "../demo/markdown.js";

const now = Date.parse("2026-12-03T12:00:00Z");
const api = (data, path, method = "GET", input = {}, slot = "longlong", time = now) =>
  dispatchPreview(data, "/api/" + path, method, input, slot, time);
const denied = (action, status) => assert.throws(action, error => error.status === status);

test("the preview sandbox never imports production data and has no admin", () => {
  const data = emptyPreview();
  const session = api(data, "session");
  assert.equal(session.user.id, "preview:longlong");
  assert.equal(session.canAdmin, false);
  assert.equal(session.canWrite, true);
  assert.equal(api(data, "session", "GET", {}, "jingjing").user.slot, "jingjing");
  assert.deepEqual(api(data, "notes").notes, []);
  denied(() => api(data, "users"), 404);
  denied(() => api(data, "session/claim-admin", "POST"), 404);
  denied(() => api(data, "logout", "POST"), 404);
});

test("development preview is opt-in by page; mode cannot change within a document", t => {
  const keys = ["document", "location", "sessionStorage"];
  const originals = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  t.after(() => keys.forEach((key, i) => {
    if (originals[i]) Object.defineProperty(globalThis, key, originals[i]);
    else delete globalThis[key];
  }));
  const storage = new Map();
  globalThis.sessionStorage = { getItem: key => storage.get(key),
    setItem: (key, value) => storage.set(key, value) };
  globalThis.location = { protocol: "https:", search: "", hash: "" };
  globalThis.document = { documentElement: { dataset: { devPreview: "true" } } };
  assert.equal(previewMode(), true);
  selectPreviewSlot("jingjing");
  assert.equal(previewSlot(), "jingjing");
  selectPreviewSlot("admin");
  assert.equal(previewSlot(), "jingjing");
  globalThis.location.hash = "#account?invite=test";
  assert.equal(previewMode(), true);
  globalThis.document = { documentElement: { dataset: { devPreview: "true" } } };
  assert.equal(previewMode(), false);
  globalThis.location.search = "?mode=demo";
  globalThis.location.hash = "";
  globalThis.document = { documentElement: { dataset: { devPreview: "true", offline: "true" } } };
  assert.equal(previewMode(), false);
  globalThis.document = { documentElement: { dataset: {} } };
  assert.equal(previewMode(), false);
  globalThis.document = { documentElement: { dataset: { devPreview: "true" } } };
  assert.equal(previewMode(), true);
  globalThis.location.search = "?mode=account";
  globalThis.document = { documentElement: {
    dataset: { devPreview: "true", staticPreview: "true" }
  } };
  assert.equal(previewMode(), true);
});

function noteForm(revision, prior) {
  const form = new FormData();
  const source = createMarkdown({ title: "Test memory", date: "2026-12-03",
    body: "# A little test\n\n![picture](photos/test.png)" });
  const photo = prior ? { path: "photos/test.png", id: prior.id } :
    { path: "photos/test.png", field: "photo" };
  form.append("note", JSON.stringify({ path: "memory.md", source, revision, assets: [photo] }));
  if (!prior) form.append("photo", new Blob(["test"], { type: "image/png" }), "test.png");
  return form;
}

test("notes and photo blobs persist in the local contract and edits retain assets", async () => {
  const data = emptyPreview();
  const path = "notes/draft%3Atest";
  const saved = api(data, path, "PUT", noteForm()).note;
  const other = api(data, "notes", "GET", {}, "jingjing").notes[0];
  assert.equal(saved.id, other.id);
  assert.equal(await other.assets[0].blob.text(), "test");
  assert.equal(Object.hasOwn(other.assets[0], "url"), false);
  const edited = api(data, path, "PUT", noteForm(saved.revision, saved.assets[0])).note;
  assert.equal(edited.assets[0].id, saved.assets[0].id);
  denied(() => api(data, path, "DELETE", { revision: saved.revision }), 409);
  assert.equal(api(data, path, "DELETE", { revision: edited.revision }).deleted, saved.id);
});

test("wishes, decor and saved records use local revisions and unlock rules", () => {
  const data = emptyPreview();
  denied(() => api(data, "room/decor", "PUT", { equipped: ["moon"] }), 409);
  const wish = api(data, "room/wishes", "POST", { title: "See the sea" }).wish;
  assert.equal(api(data, "room/wishes", "GET", {}, "jingjing").wishes[0].id, wish.id);
  const completed = api(data, "room/wishes/" + wish.id, "PATCH",
    { revision: wish.revision, done: true }, "jingjing").wish;
  const decor = api(data, "room/decor", "PUT", { equipped: ["flowers", "cushion"] }).decor;
  assert.deepEqual(decor.earned, ["flowers", "cushion"]);
  denied(() => api(data, "room/wishes/" + wish.id, "DELETE", { revision: wish.revision }), 409);
  api(data, "room/wishes/" + wish.id, "DELETE", { revision: completed.revision });
  assert.ok(api(data, "room/decor").decor.available.includes("cushion"));
});

test("two simulated roles see different mailbox directions and only sender withdraws", () => {
  const data = emptyPreview();
  const letter = api(data, "room/letters", "POST", { title: "Hi", message: "Test" }).letter;
  assert.equal(letter.direction, "sent");
  assert.equal(api(data, "room/letters", "GET", {}, "jingjing").letters[0].direction, "received");
  const path = "room/letters/" + letter.id;
  denied(() => api(data, path, "DELETE", { revision: letter.revision }, "jingjing"), 404);
  api(data, path, "DELETE", { revision: letter.revision });
  assert.equal(api(data, "room/letters").letters.length, 0);
});

test("pet care, signal throttling, shared rituals and annual dates retain behavior", () => {
  const data = emptyPreview();
  const pet = api(data, "room/pet", "PUT", { action: "feed" }).pet;
  assert.equal(pet.count, 1);
  denied(() => api(data, "room/pet", "PUT", { action: "play", revision: pet.revision }), 429);
  const signal = api(data, "room/signal", "PUT", { kind: "hug" }).signal;
  assert.deepEqual(api(data, "room/signal", "GET", {}, "jingjing").signal.received, signal.sent);
  denied(() => api(data, "room/signal", "PUT", { kind: "miss", revision: signal.revision }), 429);
  const day = api(data, "room/ritual").ritual.day;
  const ritual = api(data, "room/ritual", "PUT", { day, kind: "date" }).ritual;
  assert.equal(api(data, "room/ritual", "GET", {}, "jingjing").ritual.date, 1);
  assert.equal(api(data, "room/ritual", "GET", {}, "jingjing", now + 86400000).ritual.date, 0);
  const date = api(data, "anniversary", "PUT", { value: { name: "Day", month: 2, day: 29 } });
  assert.equal(api(data, "anniversary", "GET", {}, "jingjing").value.day, 29);
  assert.equal(api(data, "anniversary", "DELETE", { revision: date.revision }).value, null);
  assert.ok(ritual.revision);
});

test("both local test matches retain turns, conflicts and unrevealed-piece display", () => {
  const data = emptyPreview();
  const gomoku = "room/game/gomoku";
  const start = api(data, gomoku, "PUT", { action: "start" }).match;
  denied(() => api(data, gomoku, "PUT",
    { action: "place", index: 0, revision: start.revision }, "jingjing"), 409);
  const move = api(data, gomoku, "PUT", { action: "place", index: 0, revision: start.revision });
  assert.equal(api(data, gomoku, "GET", {}, "jingjing").match.game.board.cells[0], 1);
  denied(() => api(data, gomoku, "PUT",
    { action: "place", index: 1, revision: start.revision }), 409);
  assert.equal(move.match.game.board.moves, 1);
  const junqi = api(data, "room/game/junqi", "PUT", { action: "start" }).match;
  assert.ok(junqi.game.board.board.every(piece => Object.keys(piece).join() === "faceUp"));
  const revealed = api(data, "room/game/junqi", "PUT",
    { action: "flip", index: 0, revision: junqi.revision }).match;
  assert.equal(revealed.game.board.board[0].faceUp, true);
  assert.equal(revealed.game.board.board[1].faceUp, false);
});
