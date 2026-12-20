import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";
import { harness } from "./miniprogram-harness.mjs";

const fromRoot = path => new URL("../" + path, import.meta.url);
const read = path => readFileSync(fromRoot(path));
const config = path => JSON.parse(read("miniprogram/" + path + ".json"));
const home = "/pages/home/index";

function fixture(wx = {}) {
  const timers = new Map(), destinations = [];
  let now = 100000, next = 0;
  const runtime = {
    Date: class TestDate extends Date { static now() { return now; } },
    setTimeout(fn, delay) { timers.set(++next, { at: now + delay, fn }); return next; },
    clearTimeout(id) { timers.delete(id); }
  };
  const h = harness({ runtime, wx: {
    switchTab(options) { destinations.push(["switchTab", options.url]); },
    reLaunch(options) { destinations.push(["reLaunch", options.url]); },
    getWindowInfo: () => ({ statusBarHeight: 47 }), ...wx
  } });
  const tick = ms => {
    const target = now + ms;
    while (timers.size) {
      const [id, task] = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
      if (task.at > target) break;
      timers.delete(id);
      now = task.at;
      task.fn();
    }
    now = target;
  };
  return { h, page: h.open("intro"), tick, timers, destinations };
}

test("cold intro is not a tab; business entry routes stay distinct", () => {
  const app = config("app");
  assert.equal(app.pages[0], "pages/intro/index");
  assert.ok(app.tabBar.list.some(entry => "/" + entry.pagePath === home));
  assert.ok(!app.tabBar.list.some(entry => entry.pagePath === app.pages[0]));
  assert.equal(config("pages/intro/index").navigationStyle, "custom");
  assert.equal(config("pages/intro/index").disableScroll, true);
  const f = fixture();
  const detail = f.h.open("detail");
  detail.onLoad({ id: "existing-story", photo: "2" });
  const account = f.h.open("account");
  account.onShow();
  assert.equal(detail.id, "existing-story");
  assert.equal(detail.initial, 2);
  assert.equal(f.timers.size, 0);
  assert.equal(f.destinations.length, 0);
});

test("local assets match the public Web artwork and keep the added payload under 230 KiB", () => {
  const base = "miniprogram/assets/intro/";
  const film = "entrance-cinematic.webp";
  assert.deepEqual(read(base + film), read("demo/assets/" + film));
  const files = [film, "portal.webp", "duet.png", "heartfield.png"];
  assert.ok(files.reduce((sum, file) => sum + statSync(fromRoot(base + file)).size, 0)
    < 230 * 1024);
  for (const file of files) {
    assert.ok(read("miniprogram/pages/intro/index.wxml").includes(base.slice(11) + file));
  }
});

test("opening advances through portal, two lights, film, title and auto-enters only once", () => {
  const f = fixture(), p = f.page;
  p.onLoad();
  p.onShow();
  assert.equal(p.data.top, 55);
  assert.equal(p.data.phase, "portal");
  f.tick(1050);
  assert.equal(p.data.phase, "meet");
  p.imageReady();
  f.tick(1020);
  assert.equal(p.data.phase, "film");
  assert.equal(p.data.media, true);
  f.tick(1220);
  assert.equal(p.data.heading, "西窗小记");
  assert.equal(p.data.finale, true);
  f.tick(1360);
  assert.deepEqual(f.destinations, [["switchTab", home]]);
  p.enter();
  f.tick(2000);
  assert.equal(f.timers.size, 0);
  assert.equal(f.destinations.length, 1);
});

test("skip immediately replaces the entry with the home tab and cancels queued stages", () => {
  const f = fixture(), p = f.page;
  p.onLoad();
  p.onShow();
  p.enter();
  assert.deepEqual(f.destinations, [["switchTab", home]]);
  p.onHide();
  p.onUnload();
  f.tick(10000);
  assert.equal(f.timers.size, 0);
  assert.equal(f.destinations.length, 1);
});

test("background clears the intro clock; foreground does not replay or navigate twice", () => {
  const f = fixture(), p = f.page;
  p.onLoad();
  p.onShow();
  f.tick(1300);
  p.onHide();
  assert.equal(f.timers.size, 0);
  f.tick(9000);
  assert.equal(f.destinations.length, 0);
  p.onShow();
  p.onShow();
  assert.deepEqual(f.destinations, [["switchTab", home]]);
  assert.equal(f.timers.size, 0);
});

test("unload to any other route stops timers even if a later image callback fails", () => {
  const f = fixture(), p = f.page;
  p.onLoad();
  p.onShow();
  p.onUnload();
  p.imageError();
  p.imageReady();
  f.tick(10000);
  assert.equal(f.timers.size, 0);
  assert.deepEqual(f.destinations, []);
});

test("reduced motion is static and ends early, with a CSS-to-native layout probe", () => {
  const createSelectorQuery = () => ({
    select(selector) {
      assert.equal(selector, ".motion-signal");
      return { boundingClientRect: callback => callback({ width: 2 }) };
    },
    exec() {}
  });
  const f = fixture({ createSelectorQuery }), p = f.page;
  p.onLoad();
  p.onShow();
  p.onReady();
  assert.equal(p.data.phase, "still");
  f.tick(849);
  assert.equal(f.destinations.length, 0);
  f.tick(1);
  assert.deepEqual(f.destinations, [["switchTab", home]]);
  const explicit = fixture();
  explicit.page.onLoad({ motion: "off" });
  explicit.page.onShow();
  assert.equal(explicit.page.data.phase, "still");
});

test("late or broken local photo never extends the normal cold-launch limit", () => {
  const f = fixture(), p = f.page;
  p.onLoad();
  p.onShow();
  f.tick(4400);
  assert.equal(p.data.media, false);
  p.imageError();
  assert.equal(p.data.phase, "still");
  f.tick(250);
  assert.deepEqual(f.destinations, [["switchTab", home]]);
  const early = fixture();
  early.page.onLoad();
  early.page.onShow();
  early.page.imageError();
  early.tick(850);
  assert.deepEqual(early.destinations, [["switchTab", home]]);
});

test("tab errors use a non-stacking relaunch and leave a manual retry if needed", () => {
  const calls = [];
  const f = fixture({
    switchTab(options) { calls.push(["tab", options.url]); options.fail(); },
    reLaunch(options) { calls.push(["launch", options.url]); options.fail(); }
  });
  f.page.onLoad();
  f.page.onShow();
  f.page.enter();
  assert.deepEqual(calls, [["tab", home], ["launch", home]]);
  assert.equal(f.page.data.navigationError, true);
  assert.equal(f.timers.size, 0);
  f.page.enter();
  assert.equal(calls.length, 4);
});
