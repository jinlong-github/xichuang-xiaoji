import test from "node:test";
import assert from "node:assert/strict";
import { createSharedPoller, sharedRootsVisible } from "../demo/shared-poll.js";

test("shared panels use one interval and stop periodic work while hidden", () => {
  const host = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  let callback, starts = 0, stops = 0;
  const poller = createSharedPoller(host, doc, {
    set(fn, ms) { assert.equal(ms, 4000); callback = fn; return ++starts; },
    clear() { stops++; callback = null; }
  });
  const calls = [], paint = [];
  for (let i = 0; i < 12; i++) {
    poller.register({ sync: force => calls.push([i, force]), render: () => paint.push(i) });
  }
  assert.equal(starts, 1);
  assert.equal(calls.length, 12);
  callback();
  assert.equal(calls.filter(([, force]) => !force).length, 12);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(stops, 1);
  assert.equal(callback, null);
  host.dispatchEvent(new Event("access:changed"));
  assert.equal(calls.filter(([, force]) => force).length, 24);
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(starts, 2);
  host.dispatchEvent(new Event("focus"));
  host.dispatchEvent(new Event("journal:language"));
  assert.equal(paint.length, 12);
  assert.equal(calls.filter(([, force]) => force).length, 48);
  host.dispatchEvent(new Event("pagehide"));
  assert.equal(stops, 2);
  host.dispatchEvent(new Event("pageshow"));
  assert.equal(starts, 3);
});

test("disposed panels leave the shared poller and stop its idle timer", () => {
  const host = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  let calls = 0, stopped = 0;
  const poller = createSharedPoller(host, doc, {
    set: () => 1, clear: () => { stopped++; }
  });
  const dispose = poller.register({ sync: () => calls++, render() {} });
  assert.equal(calls, 1);
  dispose();
  host.dispatchEvent(new Event("focus"));
  host.dispatchEvent(new Event("pageshow"));
  assert.equal(calls, 1);
  assert.equal(stopped, 1);
});

test("a shared channel is visible through either of its connected views", () => {
  const doc = { hidden: false };
  const root = hidden => ({ isConnected: true, hidden,
    closest(selector) { return selector === "[hidden]" && this.hidden ? this : null; } });
  const home = root(false);
  const board = root(true);
  assert.equal(sharedRootsVisible([board, home], doc), true);
  home.hidden = true;
  assert.equal(sharedRootsVisible([board, home], doc), false);
  board.hidden = false;
  assert.equal(sharedRootsVisible([board, home], doc), true);
  doc.hidden = true;
  assert.equal(sharedRootsVisible([board, home], doc), false);
  doc.hidden = false;
  board.isConnected = false;
  assert.equal(sharedRootsVisible([board, home], doc), false);
});

test("active partner waits use one faster timer without speeding unrelated panels", () => {
  const host = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const active = new Map();
  let timer = 0, waiting = false, normal = 0, game = 0;
  const poller = createSharedPoller(host, doc, {
    set(fn, ms) { active.set(++timer, { fn, ms }); return timer; },
    clear(id) { active.delete(id); }
  });
  poller.register({ sync: force => { if (!force) normal++; }, render() {} });
  poller.register({ sync: force => { if (!force) game++; }, fast: () => waiting,
    render() {} });
  const current = () => {
    assert.equal(active.size, 1);
    return active.values().next().value;
  };
  assert.equal(current().ms, 4000);
  waiting = true;
  poller.refresh();
  assert.equal(current().ms, 1000);
  for (let step = 0; step < 3; step++) current().fn();
  assert.deepEqual([normal, game], [0, 3]);
  current().fn();
  assert.deepEqual([normal, game], [1, 4]);
  waiting = false;
  poller.refresh();
  assert.equal(current().ms, 4000);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(active.size, 0);
});
