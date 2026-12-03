import assert from "node:assert/strict";
import { createEntranceController, mountEntrance } from "../demo/entrance.js";

export class Element extends EventTarget {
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

function trackTimeouts() {
  const schedule = globalThis.setTimeout;
  const cancel = globalThis.clearTimeout;
  const pending = new Set(), clearedExpired = [];
  let peak = 0;
  return { pending, clearedExpired,
    get peak() { return peak; },
    setTimeout(callback, delay, ...args) {
      const timer = schedule(() => {
        pending.delete(timer);
        callback(...args);
      }, delay);
      pending.add(timer);
      peak = Math.max(peak, pending.size);
      return timer;
    },
    clearTimeout(timer) {
      if (!pending.delete(timer)) clearedExpired.push(timer);
      cancel(timer);
    }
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

export function fixture(t, options = {}) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const context = page(options);
  context.frames = frames();
  context.timers = trackTimeouts();
  context.flow = options.noFlow ? null : flowSpy();
  context.location = { hash: options.hash ?? "" };
  context.storageCalls = 0;
  const blockedStorage = () => { context.storageCalls++; throw new Error("Storage blocked"); };
  const restore = replaceGlobals({ document: context.document, window: context.window,
    location: context.location,
    setTimeout: context.timers.setTimeout, clearTimeout: context.timers.clearTimeout,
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

export function assertGate(context, phase) {
  assert.equal(context.dialog.open, true);
  assert.equal(context.root.dataset.introActive, "true");
  if (phase) assert.equal(context.dialog.dataset.phase, phase);
}
export function assertReleased(context) {
  assert.equal(context.dialog.open, false);
  assert.equal(context.root.dataset.introActive, undefined);
}
export function click(context, action = "enter") {
  context.dialog.nodes[".entrance-" + action].dispatchEvent(new Event("click"));
}
export function motion(context, value) {
  context.root.dataset.motion = value;
  context.window.dispatchEvent(new Event("journal:motion"));
}

