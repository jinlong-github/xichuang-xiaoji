import test from "node:test";
import assert from "node:assert/strict";
import { createEntranceController, mountEntrance, shouldPlayEntrance } from "../demo/entrance.js";

const seenKey = "xichuang-entrance-v2";

class Element extends EventTarget {
  constructor() {
    super();
    this.dataset = {};
    this.children = [];
    this.attributes = new Map();
    this.focuses = [];
    this.isConnected = true;
    this.hidden = false;
  }
  focus(options) { this.focuses.push(options); document.activeElement = this; }
  closest(selector) { return selector === "[hidden]" && this.hidden ? this : null; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  removeAttribute(name) {
    this.attributes.delete(name);
    if (name === "data-intro-active") delete this.dataset.introActive;
  }
  append(...items) {
    this.children.push(...items);
    items.forEach(item => { item.isConnected = true; });
  }
  prepend(...items) { this.children.unshift(...items); }
  remove() { this.isConnected = false; }
}

class Dialog extends Element {
  constructor() {
    super();
    this.open = false;
    this.showCalls = 0;
    this.closeCalls = 0;
    this.failShow = false;
    this.nodes = Object.fromEntries([".entrance-skip", ".entrance-enter", "h2",
      ".entrance-caption"].map(selector => [selector, new Element()]));
  }
  querySelector(selector) { return this.nodes[selector] ?? null; }
  querySelectorAll(selector) {
    return selector === "button" ?
      [this.nodes[".entrance-skip"], this.nodes[".entrance-enter"]] : [];
  }
  showModal() {
    this.showCalls++;
    if (this.failShow || !this.isConnected) throw new Error("Dialog unavailable");
    this.open = true;
  }
  close() {
    if (!this.open) return;
    this.closeCalls++;
    this.open = false;
    this.dispatchEvent(new Event("close"));
  }
}

function page(options) {
  const root = new Element();
  root.dataset.motion = options.motion ?? "on";
  const main = new Element(), opener = new Element(), replay = new Element();
  const dialog = new Dialog();
  replay.hidden = true;
  const body = new Element();
  const doc = Object.assign(new EventTarget(), {
    documentElement: root, body, activeElement: opener, hidden: Boolean(options.hidden),
    otherDialog: Boolean(options.otherDialog),
    createElement: tag => tag === "dialog" ? dialog : new Element(),
    querySelector(selector) {
      if (selector === "#main") return main;
      if (selector === "#entrance-replay") return replay;
      if (selector === "dialog[open]") return this.otherDialog || dialog.open ? dialog : null;
      if (selector === "#love-entrance") {
        return body.children.find(item => item.id === "love-entrance" && item.isConnected) ?? null;
      }
      return null;
    }
  });
  return { document: doc, window: new EventTarget(), root, main, opener, replay, dialog };
}

function storage(options) {
  const values = new Map(options.seen ? [[seenKey, "1"]] : []);
  const writes = [];
  return { values, writes,
    getItem(key) {
      if (options.readFailure) throw new Error("Storage blocked");
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (options.writeFailure) throw new Error("Storage blocked");
      writes.push([key, value]);
      values.set(key, value);
    }
  };
}

function frames() {
  const pending = new Map();
  let sequence = 0;
  return { pending,
    request: callback => { pending.set(++sequence, callback); return sequence; },
    cancel: id => pending.delete(id),
    flush() {
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach(callback => callback(0));
    }
  };
}

function flowSpy() {
  const calls = { starts: [], phases: [], stops: 0, disposals: 0 };
  return { calls,
    start: still => calls.starts.push(still),
    setPhase: phase => calls.phases.push(phase),
    stop() { calls.stops++; },
    dispose() { calls.disposals++; }
  };
}

function replaceGlobals(replacements) {
  const originals = Object.keys(replacements).map(key =>
    [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const [key, value] of Object.entries(replacements)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  return () => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  };
}

function fixture(t, options = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const context = page(options);
  context.storage = storage(options);
  context.frames = frames();
  context.location = { hash: options.hash ?? "" };
  context.announcements = 0;
  context.window.addEventListener("journal:entrance", () => { context.announcements++; });
  const restore = replaceGlobals({ document: context.document, window: context.window,
    location: context.location, sessionStorage: context.storage,
    requestAnimationFrame: context.frames.request, cancelAnimationFrame: context.frames.cancel });
  const controllers = [];
  context.mount = () => {
    const controller = mountEntrance();
    if (controller) controllers.push(controller);
    return controller;
  };
  if (!options.mount) {
    context.controller = createEntranceController(context.dialog, options.flow ?? null);
    controllers.push(context.controller);
  }
  t.after(() => { controllers.forEach(controller => controller.dispose()); restore(); });
  return context;
}

function assertReleased(context) {
  assert.equal(context.dialog.open, false);
  assert.equal(context.root.dataset.introActive, undefined);
}

test("only an unseen home landing with motion enabled qualifies for automatic entrance", () => {
  for (const hash of ["", "#home"]) assert.equal(shouldPlayEntrance(hash, "on", false), true);
  for (const hash of ["#main", "#album", "#account?invite=token", "#desk", "#memory-timeline",
    "#timeline", "#games", "#unknown", "#home?return=account"]) {
    assert.equal(shouldPlayEntrance(hash, "on", false), false, hash);
  }
  assert.equal(shouldPlayEntrance("", "off", false), false);
  assert.equal(shouldPlayEntrance("", undefined, false), false);
  assert.equal(shouldPlayEntrance("", "on", true), false);
});

test("hands precede the silhouettes and automatic entrance finishes at 9600ms", t => {
  const flow = flowSpy();
  const context = fixture(t, { flow });
  assert.equal(context.controller.play(true), true);
  assert.equal(context.root.dataset.introActive, "true");
  assert.deepEqual(context.storage.writes, [[seenKey, "1"]]);
  assert.equal(context.document.activeElement, context.dialog.nodes[".entrance-skip"]);
  assert.equal(context.dialog.dataset.phase, "hearts");
  assert.deepEqual(flow.calls.starts, [false]);
  for (const [elapsed, phase] of [[1799, "hearts"], [1, "hands"], [2199, "hands"],
    [1, "together"], [4199, "together"], [1, "reveal"], [1399, "reveal"]]) {
    t.mock.timers.tick(elapsed);
    assert.equal(context.dialog.dataset.phase, phase);
    assert.equal(context.dialog.open, true);
  }
  t.mock.timers.tick(1);
  assertReleased(context);
  assert.equal(context.document.activeElement, context.main);
  assert.deepEqual(context.main.focuses, [{ preventScroll: true }]);
  t.mock.timers.tick(20000);
  assert.equal(context.dialog.closeCalls, 1);
  assert.equal(context.main.focuses.length, 1);
  assert.equal(context.announcements, 2);
  assert.deepEqual(flow.calls.phases, ["hearts", "hands", "together", "reveal"]);
  assert.equal(flow.calls.stops, 1);
});

for (const action of ["skip", "enter", "Escape"]) {
  test(action + " releases an active entrance and cancels its pending completion", t => {
    const flow = flowSpy();
    const context = fixture(t, { flow });
    context.controller.play();
    const event = new Event(action === "Escape" ? "cancel" : "click", { cancelable: true });
    const target = action === "Escape" ? context.dialog :
      context.dialog.nodes[".entrance-" + action];
    target.dispatchEvent(event);
    if (action === "Escape") assert.equal(event.defaultPrevented, true);
    assertReleased(context);
    assert.equal(context.document.activeElement, context.opener);
    t.mock.timers.tick(20000);
    assert.equal(context.dialog.closeCalls, 1);
    assert.deepEqual(context.opener.focuses, [{ preventScroll: true }]);
    assert.equal(context.announcements, 2);
    assert.equal(flow.calls.stops, 1);
    assert.deepEqual(flow.calls.phases, ["hearts"]);
  });
}

test("repeated play and finish do not duplicate locks, timers or focus restoration", t => {
  const flow = flowSpy();
  const context = fixture(t, { flow });
  assert.equal(context.controller.play(), true);
  assert.equal(context.controller.play(), false);
  assert.equal(context.dialog.showCalls, 1);
  assert.equal(context.storage.writes.length, 1);
  context.controller.finish();
  context.controller.finish();
  t.mock.timers.tick(20000);
  assertReleased(context);
  assert.equal(context.opener.focuses.length, 1);
  assert.equal(context.announcements, 2);
  assert.deepEqual(flow.calls.starts, [false]);
  assert.equal(flow.calls.stops, 1);
  assert.equal(context.controller.play(), true);
  context.controller.finish();
  assert.equal(context.dialog.showCalls, 2);
  assert.equal(context.dialog.closeCalls, 2);
  assert.deepEqual(flow.calls.starts, [false, false]);
  assert.equal(flow.calls.stops, 2);
});

test("hash navigation releases the overlay without restoring an obsolete focus target", t => {
  const flow = flowSpy();
  const context = fixture(t, { flow });
  context.controller.play(true);
  const destination = new Element();
  context.document.activeElement = destination;
  context.location.hash = "#account?invite=keep-this";
  context.window.dispatchEvent(new Event("hashchange"));
  assertReleased(context);
  t.mock.timers.tick(20000);
  assert.equal(context.document.activeElement, destination);
  assert.equal(context.main.focuses.length, 0);
  assert.equal(context.opener.focuses.length, 0);
  assert.equal(context.location.hash, "#account?invite=keep-this");
  assert.equal(flow.calls.stops, 1);
});

for (const reason of ["pagehide", "hidden", "motion-off", "native-close"]) {
  test(reason + " releases the active lock and cancels later callbacks", t => {
    const flow = flowSpy();
    const context = fixture(t, { flow });
    context.controller.play();
    if (reason === "hidden") {
      context.document.hidden = true;
      context.document.dispatchEvent(new Event("visibilitychange"));
    } else if (reason === "motion-off") {
      context.root.dataset.motion = "off";
      context.window.dispatchEvent(new Event("journal:motion"));
    } else if (reason === "native-close") context.dialog.close();
    else context.window.dispatchEvent(new Event("pagehide"));
    assertReleased(context);
    t.mock.timers.tick(20000);
    assert.equal(context.dialog.closeCalls, 1);
    assert.equal(context.opener.focuses.length, reason === "motion-off" ? 1 : 0);
    assert.equal(context.announcements, 2);
    assert.equal(flow.calls.stops, 1);
    assert.deepEqual(flow.calls.phases, ["hearts"]);
  });
}

for (const option of ["hidden", "otherDialog"]) {
  test("entrance does not open while " + option + " is active", t => {
    const context = fixture(t, { [option]: true });
    assert.equal(context.controller.play(true), false);
    assert.equal(context.controller.play(), false);
    assertReleased(context);
    assert.equal(context.dialog.showCalls, 0);
    assert.equal(context.storage.writes.length, 0);
  });
}

test("showModal failure never acquires a page lock or marks the session as seen", t => {
  const flow = flowSpy();
  const context = fixture(t, { flow });
  context.dialog.failShow = true;
  assert.equal(context.controller.play(true), false);
  assertReleased(context);
  t.mock.timers.tick(20000);
  assert.equal(context.storage.writes.length, 0);
  assert.equal(context.main.focuses.length, 0);
  assert.equal(context.announcements, 0);
  assert.deepEqual(flow.calls.starts, []);
  context.dialog.failShow = false;
  assert.equal(context.controller.play(true), true);
  context.controller.finish();
});

test("blocked session writes abort automatic opening but leave manual replay usable", t => {
  const context = fixture(t, { writeFailure: true });
  assert.equal(context.controller.play(true), false);
  assertReleased(context);
  t.mock.timers.tick(20000);
  assert.equal(context.dialog.closeCalls, 1);
  assert.equal(context.storage.values.size, 0);
  assert.equal(context.controller.play(), true);
  context.dialog.nodes[".entrance-skip"].dispatchEvent(new Event("click"));
  assertReleased(context);
});

test("manual replay with motion off remains a static scene with working close controls", t => {
  const flow = flowSpy();
  const context = fixture(t, { motion: "off", flow });
  assert.equal(context.controller.play(true), false);
  assert.equal(context.controller.play(), true);
  assert.equal(context.dialog.dataset.still, "true");
  assert.deepEqual(flow.calls.starts, [true]);
  assert.deepEqual(flow.calls.phases, ["together"]);
  t.mock.timers.tick(60000);
  assert.equal(context.dialog.open, true);
  context.dialog.nodes[".entrance-enter"].dispatchEvent(new Event("click"));
  assertReleased(context);
  assert.deepEqual(context.opener.focuses, [{ preventScroll: true }]);
  assert.equal(flow.calls.stops, 1);
});

for (const condition of ["hidden", "disconnected"]) {
  test("finish avoids a " + condition + " return-focus element", t => {
    const context = fixture(t);
    context.controller.play();
    if (condition === "hidden") context.opener.hidden = true;
    else context.opener.isConnected = false;
    context.controller.finish();
    assertReleased(context);
    assert.equal(context.opener.focuses.length, 0);
  });
}

test("controller disposal releases locks and prevents replay even if the node reconnects", t => {
  const flow = flowSpy();
  const context = fixture(t, { flow });
  context.controller.play();
  context.controller.dispose();
  assertReleased(context);
  assert.equal(context.dialog.isConnected, false);
  context.dialog.isConnected = true;
  assert.equal(context.controller.play(), false);
  context.window.dispatchEvent(new Event("hashchange"));
  context.document.dispatchEvent(new Event("visibilitychange"));
  t.mock.timers.tick(20000);
  assert.equal(context.dialog.showCalls, 1);
  assert.equal(context.opener.focuses.length, 0);
  assert.equal(context.announcements, 2);
  assert.equal(flow.calls.stops, 1);
  assert.equal(flow.calls.disposals, 1);
});

test("a v1 session sees the new entrance once and records only the v2 marker", t => {
  const context = fixture(t, { mount: true });
  context.storage.values.set("xichuang-entrance-v1", "1");
  context.mount();
  context.frames.flush();
  assert.equal(context.dialog.open, true);
  assert.deepEqual(context.storage.writes, [[seenKey, "1"]]);
  assert.equal(context.storage.values.get("xichuang-entrance-v1"), "1");
});

test("the full entrance still finishes when no Canvas flow is available", t => {
  const context = fixture(t);
  assert.equal(context.controller.play(true), true);
  t.mock.timers.tick(4000);
  assert.equal(context.dialog.dataset.phase, "together");
  t.mock.timers.tick(5600);
  assertReleased(context);
  assert.equal(context.main.focuses.length, 1);
});

test("mount opens on the next frame and the session prevents a second automatic entrance", t => {
  const context = fixture(t, { mount: true });
  const first = context.mount();
  assertReleased(context);
  assert.equal(context.replay.hidden, false);
  assert.equal(context.mount(), undefined);
  context.frames.flush();
  assert.equal(context.dialog.open, true);
  assert.equal(context.storage.values.get(seenKey), "1");
  first.dispose();
  const second = context.mount();
  context.frames.flush();
  assertReleased(context);
  assert.equal(context.dialog.showCalls, 1);
  context.replay.dispatchEvent(new Event("click"));
  assert.equal(context.dialog.open, true);
  second.finish();
});

for (const options of [{ seen: true }, { hash: "#account?invite=token" }, { motion: "off" },
  { readFailure: true }, { writeFailure: true }]) {
  test("automatic mount bypasses the overlay for " + JSON.stringify(options), t => {
    const context = fixture(t, { mount: true, ...options });
    context.mount();
    context.frames.flush();
    assertReleased(context);
    t.mock.timers.tick(20000);
    assertReleased(context);
    assert.equal(context.replay.hidden, false);
    assert.equal(context.location.hash, options.hash ?? "");
    if (!options.seen) assert.equal(context.storage.values.size, 0);
  });
}

for (const change of ["hash", "motion"]) {
  test("automatic mount rechecks " + change + " before the scheduled opening", t => {
    const context = fixture(t, { mount: true });
    context.mount();
    if (change === "hash") context.location.hash = "#main";
    else context.root.dataset.motion = "off";
    context.frames.flush();
    assertReleased(context);
    assert.equal(context.dialog.showCalls, 0);
    assert.equal(context.storage.writes.length, 0);
  });
}

test("mounted disposal cancels the opening frame and removes the replay handler", t => {
  const context = fixture(t, { mount: true });
  const controller = context.mount();
  assert.equal(context.frames.pending.size, 1);
  controller.dispose();
  assert.equal(context.frames.pending.size, 0);
  assert.equal(context.replay.hidden, true);
  context.frames.flush();
  context.replay.dispatchEvent(new Event("click"));
  assert.equal(controller.play(), false);
  assertReleased(context);
  assert.equal(context.dialog.showCalls, 0);
  assert.equal(context.storage.writes.length, 0);
  assert.equal(context.dialog.isConnected, false);
});
