import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { harness } from "./miniprogram-harness.mjs";

const read = path => readFileSync(new URL("../miniprogram/" + path, import.meta.url), "utf8");
const template = name => read("pages/" + name + "/index.wxml");

test("HOME separates one hero write CTA from destination cards and a single axis link", () => {
  const home = template("home");
  const hero = home.slice(home.indexOf('class="hero-actions'), home.indexOf('class="love-clock"'));
  const cards = home.slice(home.indexOf('class="feature-grid"'),
    home.indexOf('id="home-dashboard"'));
  assert.match(hero, /is-primary"\s+bindtap="compose"/);
  assert.equal(hero.match(/bindtap="compose"/g).length, 1);
  assert.match(hero, /bindtap="stories"/);
  assert.match(cards, /bindtap="album"/);
  assert.match(cards, /bindtap="axis"/);
  assert.doesNotMatch(cards, /bindtap="compose"/);
  assert.match(home, /class="story-ending"/);
});

test("both search rows use accessible icon controls with the same 44px hit size", () => {
  for (const name of ["home", "album"]) {
    const wxml = template(name);
    assert.match(wxml, /class="search-controls"/);
    assert.match(wxml, /bindtap="clear" aria-label="清除搜索"/);
    assert.match(wxml, /aria-label="搜索" hover-class=/);
  }
  assert.match(read("styles/actions.wxss"), /\.ui-action\.is-icon \{ width: 44px; min-width: 44px/);
});

test("destructive detail and account controls are not grouped with edit and sign-in", () => {
  const detail = template("detail"), account = template("account");
  assert.match(detail, /class="danger-zone"[^]*?is-danger" bindtap="remove"/);
  assert.match(account, /class="account-danger"[^]*?is-danger" bindtap="logout"/);
  const viewer = template("photo");
  assert.match(viewer, /class="viewer-footer safe-bottom"[^]*?is-secondary" bindtap="story"/);
});

test("photo commands preserve selection after moving and removing", async () => {
  const removed = [];
  const h = harness({ wx: {
    getFileSystemManager: () => ({ unlink({ filePath }) { removed.push(filePath); } })
  } });
  const editor = h.open("editor");
  editor.draftId = "new";
  editor.data.fields = h.load("lib/editor-model").initial();
  editor.data.photos = ["first", "second", "third"].map(key => ({ key, local: key }));
  editor.selectPhoto({ currentTarget: { dataset: { index: 1 } } });
  editor.movePhoto();
  assert.deepEqual(Array.from(editor.data.photos, photo => photo.key),
    ["second", "first", "third"]);
  assert.equal(editor.data.selectedPhoto, 0);
  await editor.removePhoto();
  assert.deepEqual(Array.from(editor.data.photos, photo => photo.key), ["first", "third"]);
  assert.deepEqual(removed, ["second"]);
  assert.equal(editor.data.selectedPhoto, 0);
  assert.equal(h.load("lib/drafts").read("new").photos.length, 2);
});

test("photo tools do not become actionable for read-only accounts", () => {
  const h = harness({ connected: true }), editor = h.open("editor");
  editor.data.photos = [{ key: "original", id: "original" }];
  editor.selectPhoto({ currentTarget: { dataset: { index: 0 } } });
  assert.equal(editor.data.selectedPhoto, -1);
  editor.movePhoto();
  assert.equal(editor.data.photos.length, 1);
});

test("keyboard only hides the action bar; composing and private defaults remain intact", () => {
  const h = harness(), editor = h.open("editor");
  editor.data.fields = h.load("lib/editor-model").initial();
  editor.keyboard({ detail: { height: 221 } });
  assert.equal(editor.data.keyboardOpen, true);
  assert.equal(editor.data.fields.published, false);
  editor.dismissKeyboard();
  assert.equal(editor.data.keyboardOpen, false);
  assert.match(template("editor"), /wx:if="{{!keyboardOpen}}" class="savebar"/);
  assert.match(template("editor"), /for="publish-switch"/);
});

test("opening skip aligns with the system capsule when its bounds are available", () => {
  const h = harness({ wx: {
    getWindowInfo: () => ({ statusBarHeight: 47 }),
    getMenuButtonBoundingClientRect: () => ({ top: 56, height: 32 })
  } });
  const intro = h.open("intro");
  intro.onLoad();
  assert.equal(intro.data.top, 50);
  assert.match(template("intro"), /is-secondary skip-button" bindtap="enter"/);
  assert.match(template("intro"), /is-primary enter-button" bindtap="enter"/);
});
