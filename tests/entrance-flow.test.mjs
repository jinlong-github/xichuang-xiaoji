import test from "node:test";
import assert from "node:assert/strict";
import { createHeartFlow } from "../demo/entrance-flow.js";

function drawingContext() {
  const state = { draws: 0, fail: false, energy: 0, points: [] };
  const draw = () => {
    if (state.fail) throw new Error("Canvas context lost");
    state.draws++;
  };
  const context = Object.fromEntries(["setTransform", "clearRect", "save", "restore",
    "beginPath", "moveTo", "lineTo", "bezierCurveTo", "closePath", "stroke", "fill",
    "drawImage", "fillRect", "arc", "translate", "scale", "rotate"].map(name => [name, draw]));
  const gradient = () => { draw(); return { addColorStop: draw }; };
  context.createLinearGradient = gradient;
  context.createRadialGradient = gradient;
  context.clearRect = () => {
    draw();
    state.energy = 0;
    state.points = [];
  };
  context.moveTo = (x, y) => {
    draw();
    if (state.points.length < 48) state.points.push([x, y]);
  };
  context.stroke = () => {
    draw();
    state.energy += Number(context.globalAlpha) || 0;
  };
  return { context, state };
}

function frameWindow() {
  const host = new EventTarget();
  const pending = new Map(), listeners = new Map();
  const add = host.addEventListener.bind(host), remove = host.removeEventListener.bind(host);
  let sequence = 0, now = performance.now();
  Object.assign(host, {
    devicePixelRatio: 2, performance: { now: () => now },
    requestAnimationFrame(callback) { pending.set(++sequence, callback); return sequence; },
    cancelAnimationFrame(id) { pending.delete(id); },
    addEventListener(type, listener, options) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
      add(type, listener, options);
    },
    removeEventListener(type, listener, options) {
      listeners.get(type)?.delete(listener);
      remove(type, listener, options);
    }
  });
  return { host, pending,
    listenerCount: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
    advance(milliseconds = 50) {
      now += milliseconds;
      const callbacks = [...pending.values()];
      pending.clear();
      callbacks.forEach(callback => callback(now));
    }
  };
}

function fixture(t, mode = "live") {
  const frames = frameWindow();
  const { context, state } = drawingContext();
  const box = { width: 640, height: 480 };
  const attributes = new Map();
  const doc = { defaultView: frames.host };
  const canvas = { width: 0, height: 0, clientWidth: box.width, clientHeight: box.height,
    style: {}, ownerDocument: doc, getBoundingClientRect: () => box,
    setAttribute: (name, value) => attributes.set(name, String(value)),
    getAttribute: name => attributes.get(name) ?? null,
    getContext() {
      if (mode === "throws") throw new Error("Canvas unavailable");
      return mode === "null" ? null : context;
    }
  };
  doc.createElement = () => ({ width: 0, height: 0, getContext: () => context });
  const flow = createHeartFlow(canvas);
  t.after(() => flow.dispose());
  return { flow, canvas, box, context, state, frames };
}

test("a missing Canvas provides safe lifecycle methods without browser globals", () => {
  const flow = createHeartFlow(null);
  assert.doesNotThrow(() => {
    flow.setPhase("hands");
    flow.start();
    flow.start(true);
    flow.stop();
    flow.dispose();
    flow.start();
  });
});

for (const mode of ["null", "throws"]) {
  test("getContext " + mode + " keeps a no-op flow without frames or listeners", t => {
    const { flow, frames, canvas } = fixture(t, mode);
    assert.doesNotThrow(() => {
      flow.setPhase("hands");
      flow.start();
      flow.start(true);
      flow.stop();
      flow.dispose();
    });
    assert.equal(frames.pending.size, 0);
    assert.equal(frames.listenerCount(), 0);
    assert.equal(canvas.getAttribute("data-ready"), "false");
  });
}

test("repeated starts and ready ambience share one loop; stop cancels future drawing", t => {
  const { flow, frames, state, canvas } = fixture(t);
  flow.setPhase("hands");
  flow.start();
  assert.equal(frames.pending.size, 1);
  assert.equal(canvas.getAttribute("data-ready"), "true");
  frames.advance();
  assert.ok(state.draws > 0);
  assert.equal(frames.pending.size, 1);
  flow.start();
  for (const phase of ["hearts", "hands", "together", "reveal", "ready"]) flow.setPhase(phase);
  assert.equal(frames.pending.size, 1);
  const readyDraws = state.draws;
  for (let frame = 0; frame < 5; frame++) frames.advance();
  assert.ok(state.draws > readyDraws);
  assert.equal(frames.pending.size, 1);
  flow.stop();
  flow.stop();
  assert.equal(frames.pending.size, 0);
  assert.equal(canvas.getAttribute("data-ready"), "false");
  const draws = state.draws;
  frames.advance();
  assert.equal(state.draws, draws);
  flow.start();
  assert.equal(frames.pending.size, 1);
  assert.equal(canvas.getAttribute("data-ready"), "true");
  flow.dispose();
  assert.equal(frames.pending.size, 0);
  assert.equal(frames.listenerCount(), 0);
  assert.equal(canvas.getAttribute("data-ready"), "false");
  flow.start();
  frames.host.dispatchEvent(new Event("resize"));
  frames.advance();
  assert.equal(frames.pending.size, 0);
});

test("static replay paints without a loop and replaces any earlier animation frame", t => {
  const { flow, frames, state, canvas } = fixture(t);
  flow.start();
  assert.equal(frames.pending.size, 1);
  const before = state.draws;
  flow.setPhase("together");
  flow.start(true);
  assert.ok(state.draws > before);
  assert.equal(frames.pending.size, 0);
  assert.equal(canvas.getAttribute("data-ready"), "true");
  const draws = state.draws;
  frames.advance();
  assert.equal(state.draws, draws);
  frames.host.dispatchEvent(new Event("resize"));
  assert.equal(frames.pending.size, 0);
  assert.equal(canvas.getAttribute("data-ready"), "true");
});

test("resizing an active canvas redraws without creating a second frame loop", t => {
  const { flow, frames, state, box, canvas } = fixture(t);
  flow.start();
  frames.advance();
  const before = state.draws;
  box.width = 920;
  frames.host.dispatchEvent(new Event("resize"));
  assert.ok(state.draws > before);
  assert.equal(frames.pending.size, 1);
  assert.equal(canvas.getAttribute("data-ready"), "true");
  frames.advance();
  assert.equal(frames.pending.size, 1);
});

for (const stage of ["start", "frame", "resize"]) {
  test("Canvas failure during " + stage + " stops drawing without blocking the entrance", t => {
    const { flow, frames, state, canvas } = fixture(t);
    if (stage !== "start") flow.start();
    state.fail = true;
    assert.doesNotThrow(() => {
      if (stage === "start") flow.start();
      if (stage === "resize") frames.host.dispatchEvent(new Event("resize"));
      frames.advance();
    });
    assert.equal(frames.pending.size, 0);
    assert.equal(canvas.getAttribute("data-ready"), "false");
    const draws = state.draws;
    frames.advance();
    assert.equal(state.draws, draws);
    assert.doesNotThrow(() => flow.dispose());
    assert.equal(frames.listenerCount(), 0);
    assert.equal(canvas.getAttribute("data-ready"), "false");
  });
}

test("disposal before the first start removes subscriptions and prevents later work", t => {
  const { flow, frames, state, canvas } = fixture(t);
  flow.dispose();
  flow.dispose();
  const draws = state.draws;
  flow.start();
  flow.start(true);
  flow.setPhase("together");
  frames.host.dispatchEvent(new Event("resize"));
  frames.advance();
  assert.equal(frames.pending.size, 0);
  assert.equal(frames.listenerCount(), 0);
  assert.equal(state.draws, draws);
  assert.equal(canvas.getAttribute("data-ready"), "false");
});

test("dissolve restores water over four seconds and joins hearts without a position reset", t => {
  const { flow, frames, state, canvas } = fixture(t);
  flow.setPhase("ready");
  flow.start();
  frames.advance(0);
  const before = state.draws;
  flow.setPhase("dissolve");
  assert.equal(state.draws, before);
  frames.advance(50);
  const early = state.energy;
  frames.advance(1950);
  const middle = state.energy;
  frames.advance(2000);
  assert.ok(early < middle, "incoming water fades in instead of appearing at full strength");
  assert.ok(middle < state.energy, "dissolve continues developing through its fourth second");
  const seam = state.points.map(point => [...point]);
  const painted = state.draws;
  flow.setPhase("hearts");
  assert.equal(state.draws, painted, "a phase change does not clear or restart the canvas");
  frames.host.dispatchEvent(new Event("resize"));
  assert.deepEqual(state.points, seam, "the next cycle retains the current water positions");
  assert.equal(canvas.getAttribute("data-ready"), "true");
  assert.equal(frames.pending.size, 1);
});

test("repeated 28-second cycles retain one frame loop and a fixed set of listeners", t => {
  const { flow, frames, state, canvas } = fixture(t);
  const timing = [["hearts", 4], ["hands", 4], ["together", 8], ["ready", 8], ["dissolve", 4]];
  flow.start();
  frames.advance(0);
  const listeners = frames.listenerCount();
  const first = state.points.map(point => [...point]);
  for (let round = 0; round < 3; round++) {
    for (const [phase, seconds] of timing) {
      const before = state.draws;
      flow.setPhase(phase);
      assert.equal(state.draws, before);
      for (let second = 0; second < seconds; second++) {
        frames.advance(1000);
        assert.equal(frames.pending.size, 1);
        assert.equal(frames.listenerCount(), listeners);
        assert.equal(canvas.getAttribute("data-ready"), "true");
      }
    }
  }
  assert.notDeepEqual(state.points, first);
  flow.stop();
  assert.equal(frames.pending.size, 0);
  flow.dispose();
  assert.equal(frames.listenerCount(), 0);
});

test("stopped entrance releases the backing bitmap and rebuilds only on replay", t => {
  const { flow, frames, canvas } = fixture(t);
  flow.start();
  assert.ok(canvas.width * canvas.height > 1);
  flow.stop();
  assert.equal(canvas.width * canvas.height, 1);
  assert.equal(frames.pending.size, 0);
  flow.start(true);
  assert.ok(canvas.width * canvas.height > 1);
  assert.equal(frames.pending.size, 0);
  flow.dispose();
  assert.equal(canvas.width * canvas.height, 1);
});
