import test from "node:test";
import assert from "node:assert/strict";
import { createEntranceController, mountEntrance, shouldPlayEntrance } from "../demo/entrance.js";

class Element extends EventTarget {
  constructor() {
    super();
    Object.assign(this, { dataset: {}, children: [], attributes: new Map(), focuses: [],
      isConnected: true, hidden: false });
  }
  focus(options) { this.focuses.push(options); document.activeElement = this; }
  closest(selector) { return selector === "[hidden]" && this.hidden ? this : null; }
  setAttribute(name, value) {
    this.attributes.set(name, value);
    if (name.startsWith("data-")) this.dataset[this.dataKey(name)] = value;
  }
  removeAttribute(name) {
    this.attributes.delete(name);
    if (name.startsWith("data-")) delete this.dataset[this.dataKey(name)];
    if (name === "open") this.open = false;
  }
  dataKey(name) { return name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()); }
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
    Object.assign(this, { open: false, showCalls: 0, closeCalls: 0, failShow: false });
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
  if (options.boot) root.dataset.entranceBoot = options.boot;
  const main = new Element(), opener = new Element(), replay = new Element();
  const dialog = new Dialog(), body = new Element();
  const loading = new Element();
  loading.open = options.loadingOpen ?? true;
  replay.hidden = true;
  const doc = Object.assign(new EventTarget(), {
    documentElement: root, body, activeElement: opener, hidden: Boolean(options.hidden),
    otherDialog: Boolean(options.otherDialog),
    createElement: tag => tag === "dialog" ? dialog : new Element(),
    querySelector(selector) {
      if (selector === "#main") return main;
      if (selector === "#entrance-replay") return replay;
      if (selector === "#entrance-loading") return options.boot ? loading : null;
      if (selector === "dialog[open]") return this.otherDialog || dialog.open ? dialog : null;
      if (selector === "#love-entrance") {
        return body.children.find(item => item.id === "love-entrance" && item.isConnected) ?? null;
      }
      return null;
    }
  });
  return { document: doc, window: new EventTarget(), root, main, opener, replay, dialog, loading };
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
  context.frames = frames();
  context.flow = options.noFlow ? null : flowSpy();
  context.location = { hash: options.hash ?? "" };
  context.storageCalls = 0;
  const blockedStorage = () => { context.storageCalls++; throw new Error("Storage blocked"); };
  const restore = replaceGlobals({ document: context.document, window: context.window,
    location: context.location,
    sessionStorage: { getItem: blockedStorage, setItem: blockedStorage },
    requestAnimationFrame: context.frames.request, cancelAnimationFrame: context.frames.cancel });
  const controllers = [];
  context.mount = () => {
    const controller = mountEntrance();
    if (controller) controllers.push(controller);
    return controller;
  };
  if (!options.mount) {
    context.controller = createEntranceController(context.dialog, context.flow);
    controllers.push(context.controller);
  }
  t.after(() => { controllers.forEach(controller => controller.dispose()); restore(); });
  return context;
}

function assertGate(context, phase) {
  assert.equal(context.dialog.open, true);
  assert.equal(context.root.dataset.introActive, "true");
  if (phase) assert.equal(context.dialog.dataset.phase, phase);
}
function assertReleased(context) {
  assert.equal(context.dialog.open, false);
  assert.equal(context.root.dataset.introActive, undefined);
}
function click(context, action = "enter") {
  context.dialog.nodes[".entrance-" + action].dispatchEvent(new Event("click"));
}
function motion(context, value) {
  context.root.dataset.motion = value;
  context.window.dispatchEvent(new Event("journal:motion"));
}

test("only the home URL qualifies; motion and remembered sessions do not bypass the gate", () => {
  for (const hash of ["", "#home"]) assert.equal(shouldPlayEntrance(hash), true);
  for (const hash of ["#main", "#album", "#account?invite=token", "#desk", "#memory-timeline",
    "#timeline", "#games", "#unknown", "#home?return=account"]) {
    assert.equal(shouldPlayEntrance(hash), false, hash);
  }
});

test("hands precede the figures and ready stays locked beyond sixty seconds", t => {
  const context = fixture(t);
  assert.equal(context.controller.play(true), true);
  assertGate(context, "hearts");
  assert.equal(context.document.activeElement, context.dialog.nodes[".entrance-enter"]);
  for (const [elapsed, phase] of [[1599, "hearts"], [1, "hands"], [1799, "hands"],
    [1, "together"], [4199, "together"], [1, "ready"], [60000, "ready"]]) {
    t.mock.timers.tick(elapsed);
    assertGate(context, phase);
  }
  assert.equal(context.dialog.closeCalls, 0);
  assert.equal(context.main.focuses.length, 0);
  assert.equal(context.storageCalls, 0);
  assert.deepEqual(context.flow.calls.phases, ["hearts", "hands", "together", "ready"]);
});

test("only Enter leaves: repeated clicks share the exact 800ms transition and cancel phases", t => {
  const context = fixture(t);
  context.controller.play(true);
  assert.equal(context.controller.play(), false);
  click(context);
  assert.equal(context.dialog.dataset.leaving, "true");
  t.mock.timers.tick(400);
  click(context);
  t.mock.timers.tick(399);
  assertGate(context);
  t.mock.timers.tick(1);
  assertReleased(context);
  assert.equal(context.document.activeElement, context.main);
  assert.deepEqual(context.main.focuses, [{ preventScroll: true }]);
  t.mock.timers.tick(60000);
  assert.equal(context.dialog.showCalls, 1);
  assert.equal(context.dialog.closeCalls, 1);
  assert.deepEqual(context.flow.calls.phases, ["hearts", "reveal"]);
  assert.equal(context.flow.calls.stops, 1);
});

for (const action of ["skip", "Escape"]) {
  test(action + " settles the scene and focuses Enter without revealing the homepage", t => {
    const context = fixture(t);
    context.controller.play();
    const event = new Event(action === "Escape" ? "cancel" : "click", { cancelable: true });
    const target = action === "Escape" ? context.dialog : context.dialog.nodes[".entrance-skip"];
    target.dispatchEvent(event);
    if (action === "Escape") assert.equal(event.defaultPrevented, true);
    assertGate(context, "ready");
    assert.equal(context.document.activeElement, context.dialog.nodes[".entrance-enter"]);
    t.mock.timers.tick(60000);
    assertGate(context, "ready");
    assert.equal(context.opener.focuses.length, 0);
    assert.deepEqual(context.flow.calls.phases, ["hearts", "ready"]);
  });
}

test("Escape key prevents native dismissal and page handlers while other keys stay native", t => {
  const context = fixture(t);
  context.controller.play(true);
  for (const key of ["Tab", "ArrowRight", "Escape"]) {
    const event = Object.assign(new Event("keydown", { cancelable: true, bubbles: true }), { key });
    context.dialog.dispatchEvent(event);
    assert.equal(event.defaultPrevented, key === "Escape");
    assert.equal(event.cancelBubble, key === "Escape");
    assertGate(context, key === "Escape" ? "ready" : "hearts");
  }
  assert.equal(context.document.activeElement, context.dialog.nodes[".entrance-enter"]);
  t.mock.timers.tick(60000);
  assertGate(context, "ready");
  assert.equal(context.dialog.closeCalls, 0);
  assert.equal(context.main.focuses.length, 0);
  assert.deepEqual(context.flow.calls.phases, ["hearts", "ready"]);
});

test("motion off opens a static gate and requires an explicit immediate Enter", t => {
  const context = fixture(t, { motion: "off" });
  assert.equal(context.controller.play(true), true);
  assertGate(context, "ready");
  assert.equal(context.dialog.dataset.still, "true");
  t.mock.timers.tick(60000);
  assertGate(context, "ready");
  assert.deepEqual(context.flow.calls.starts, [true]);
  click(context);
  assertReleased(context);
  assert.equal(context.main.focuses.length, 1);
});

test("changing motion preserves the gate and resumes ready ambience without replaying", t => {
  const context = fixture(t);
  context.controller.play();
  motion(context, "off");
  assertGate(context, "ready");
  assert.equal(context.dialog.dataset.still, "true");
  t.mock.timers.tick(60000);
  assertGate(context, "ready");
  motion(context, "on");
  assertGate(context, "ready");
  assert.equal(context.dialog.dataset.still, "false");
  assert.equal(context.flow.calls.starts.at(-1), false);
  t.mock.timers.tick(60000);
  assertGate(context, "ready");
  assert.equal(context.flow.calls.phases.filter(phase => phase === "hearts").length, 1);
});

for (const reason of ["visibility", "pagehide"]) {
  test(reason + " suspends drawing but preserves the gate through resume", t => {
    const context = fixture(t);
    context.controller.play();
    context.window.dispatchEvent(new Event("pageshow"));
    assertGate(context, "hearts");
    if (reason === "visibility") {
      context.document.hidden = true;
      context.document.dispatchEvent(new Event("visibilitychange"));
    } else context.window.dispatchEvent(new Event("pagehide"));
    assertGate(context, "ready");
    assert.ok(context.flow.calls.stops >= 1);
    t.mock.timers.tick(60000);
    assertGate(context, "ready");
    context.document.hidden = false;
    if (reason === "visibility") context.document.dispatchEvent(new Event("visibilitychange"));
    else context.window.dispatchEvent(new Event("pageshow"));
    assertGate(context, "ready");
    assert.equal(context.flow.calls.starts.at(-1), false);
    assert.equal(context.opener.focuses.length, 0);
    assert.equal(context.flow.calls.phases.filter(phase => phase === "hearts").length, 1);
  });
}

for (const reason of ["visibility", "pagehide", "motion-off"]) {
  test(reason + " may complete an Enter transition that the visitor already authorized", t => {
    const context = fixture(t);
    context.controller.play();
    click(context);
    if (reason === "visibility") {
      context.document.hidden = true;
      context.document.dispatchEvent(new Event("visibilitychange"));
    } else if (reason === "motion-off") motion(context, "off");
    else context.window.dispatchEvent(new Event("pagehide"));
    assertReleased(context);
    t.mock.timers.tick(60000);
    assert.equal(context.dialog.closeCalls, 1);
    assert.equal(context.flow.calls.stops, 1);
  });
}

test("home hashes keep the gate; deep links clean up without stealing focus", t => {
  const context = fixture(t);
  context.controller.play(true);
  for (const hash of ["#home", ""]) {
    context.location.hash = hash;
    context.window.dispatchEvent(new Event("hashchange"));
    assertGate(context);
  }
  const destination = new Element();
  context.document.activeElement = destination;
  context.location.hash = "#account?invite=keep-this";
  context.window.dispatchEvent(new Event("hashchange"));
  assertReleased(context);
  t.mock.timers.tick(60000);
  assert.equal(context.document.activeElement, destination);
  assert.equal(context.main.focuses.length, 0);
  assert.equal(context.location.hash, "#account?invite=keep-this");
});

for (const option of ["hidden", "otherDialog"]) {
  test("play does not open over " + option + " and acquires no lock", t => {
    const context = fixture(t, { [option]: true });
    assert.equal(context.controller.play(true), false);
    assertReleased(context);
    assert.equal(context.dialog.showCalls, 0);
    assert.equal(context.flow.calls.starts.length, 0);
  });
}

test("showModal failure acquires no lock and a later retry can open normally", t => {
  const context = fixture(t);
  context.dialog.failShow = true;
  assert.equal(context.controller.play(true), false);
  assertReleased(context);
  t.mock.timers.tick(60000);
  assert.equal(context.flow.calls.starts.length, 0);
  context.dialog.failShow = false;
  assert.equal(context.controller.play(true), true);
  assertGate(context);
});

for (const cleanup of ["native-close", "finish"]) {
  test(cleanup + " safely releases the page and cancels all later phase callbacks", t => {
    const context = fixture(t);
    context.controller.play();
    if (cleanup === "native-close") context.dialog.close();
    else context.controller.finish(false);
    assertReleased(context);
    const phases = [...context.flow.calls.phases];
    t.mock.timers.tick(60000);
    assert.deepEqual(context.flow.calls.phases, phases);
    assert.equal(context.flow.calls.stops, 1);
    assert.equal(context.opener.focuses.length, 0);
  });
}

test("manual entry restores its opener and replay starts without the old leaving state", t => {
  const context = fixture(t, { noFlow: true });
  context.replay.hidden = false;
  context.document.activeElement = context.replay;
  context.controller.play();
  click(context);
  t.mock.timers.tick(800);
  assertReleased(context);
  assert.equal(context.document.activeElement, context.replay);
  assert.deepEqual(context.replay.focuses, [{ preventScroll: true }]);
  assert.equal(context.controller.play(), true);
  assertGate(context, "hearts");
  assert.notEqual(context.dialog.dataset.leaving, "true");
});

test("dispose is idempotent, releases the lock, and prevents work after reconnection", t => {
  const context = fixture(t);
  context.controller.play();
  context.controller.dispose();
  context.controller.dispose();
  assertReleased(context);
  assert.equal(context.flow.calls.stops, 1);
  assert.equal(context.flow.calls.disposals, 1);
  context.dialog.isConnected = true;
  assert.equal(context.controller.play(), false);
  context.window.dispatchEvent(new Event("pageshow"));
  t.mock.timers.tick(60000);
  assertReleased(context);
  assert.equal(context.opener.focuses.length, 0);
});

test("each new home mount opens despite blocked storage and static preference", t => {
  const context = fixture(t, { mount: true, motion: "off", boot: "waiting" });
  const first = context.mount();
  assert.equal(context.dialog.attributes.get("closedby"), "none");
  assertReleased(context);
  assert.equal(context.mount(), undefined);
  context.frames.flush();
  assertGate(context, "ready");
  assert.equal(context.root.dataset.entranceBoot, "handed");
  assert.equal(context.loading.open, false);
  click(context);
  assertReleased(context);
  first.dispose();
  context.mount();
  context.frames.flush();
  assertGate(context, "ready");
  assert.equal(context.dialog.showCalls, 2);
  assert.equal(context.storageCalls, 0);
});

for (const late of [false, true]) {
  test("mount preserves " + (late ? "a new" : "an initial") + " deep link", t => {
    const context = fixture(t, { mount: true, hash: late ? "" : "#account?invite=token" });
    context.mount();
    context.location.hash = "#account?invite=token";
    context.frames.flush();
    assertReleased(context);
    context.location.hash = "#home";
    context.document.dispatchEvent(new Event("visibilitychange"));
    context.frames.flush();
    assertReleased(context);
    assert.equal(context.dialog.showCalls, 0);
  });
}

test("a background home load opens on first visibility and never reopens after Enter", t => {
  const context = fixture(t, { mount: true, hidden: true });
  context.mount();
  context.frames.flush();
  assertReleased(context);
  context.document.hidden = false;
  context.document.dispatchEvent(new Event("visibilitychange"));
  context.frames.flush();
  assertGate(context);
  click(context);
  t.mock.timers.tick(800);
  assertReleased(context);
  context.document.hidden = true;
  context.document.dispatchEvent(new Event("visibilitychange"));
  context.document.hidden = false;
  context.document.dispatchEvent(new Event("visibilitychange"));
  context.window.dispatchEvent(new Event("pageshow"));
  context.frames.flush();
  assertReleased(context);
  assert.equal(context.dialog.showCalls, 1);
});

test("mounted disposal removes deferred opening and replay listeners", t => {
  const context = fixture(t, { mount: true, hidden: true });
  const controller = context.mount();
  controller.dispose();
  controller.dispose();
  assert.equal(context.frames.pending.size, 0);
  assert.equal(context.replay.hidden, true);
  context.document.hidden = false;
  context.document.dispatchEvent(new Event("visibilitychange"));
  context.frames.flush();
  context.replay.dispatchEvent(new Event("click"));
  assert.equal(controller.play(), false);
  assertReleased(context);
  assert.equal(context.dialog.showCalls, 0);
});

for (const boot of ["entered", "bypassed", "waiting"]) {
  test("late modules respect " + boot + " fallback release but allow intentional replay", t => {
    const context = fixture(t, { mount: true, boot, loadingOpen: false });
    context.mount();
    context.frames.flush();
    t.mock.timers.tick(60000);
    assertReleased(context);
    assert.equal(context.dialog.showCalls, 0);
    assert.equal(context.root.dataset.entranceBoot, boot === "waiting" ? "entered" : boot);
    context.replay.dispatchEvent(new Event("click"));
    assertGate(context, "hearts");
  });
}
