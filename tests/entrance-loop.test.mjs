import test from "node:test";
import assert from "node:assert/strict";
import { fixture, assertGate, assertReleased, click, motion } from "./entrance-fixture.mjs";

// Small ticks let callbacks schedule their next cycle at the same time as in the browser.
function advance(t, duration) {
  while (duration > 0) {
    const step = Math.min(duration, 50);
    t.mock.timers.tick(step);
    duration -= step;
  }
}

function words(context) {
  return ["h2", ".entrance-caption"].map(selector => context.dialog.nodes[selector].textContent);
}

function skip(context, action) {
  if (action === "skip") click(context, "skip");
  else context.dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
}

function visibility(context, reason, hidden) {
  if (reason === "visibility") {
    context.document.hidden = hidden;
    context.document.dispatchEvent(new Event("visibilitychange"));
  } else context.window.dispatchEvent(new Event(hidden ? "pagehide" : "pageshow"));
}

test("an unentered home repeats the complete 28s cycle for over a minute with one flow", t => {
  const context = fixture(t);
  assert.equal(context.controller.play(true), true);
  const steps = [[4000, "hearts", "hands"], [4000, "hands", "together"],
    [8000, "together", "ready"], [8000, "ready", "dissolve"], [4000, "dissolve", "hearts"]];
  for (let cycle = 0; cycle < 3; cycle++) {
    for (const [duration, phase, next] of steps) {
      assertGate(context, phase);
      advance(t, duration - 1);
      assertGate(context, phase);
      advance(t, 1);
      assertGate(context, next);
    }
  }
  assert.deepEqual(context.flow.calls.phases,
    ["hearts", ...Array(3).fill(["hands", "together", "ready", "dissolve", "hearts"]).flat()]);
  assert.deepEqual(context.flow.calls.starts, [false]);
  assert.equal(context.flow.calls.stops, 0);
  assert.equal(context.dialog.closeCalls, 0);
  assert.equal(context.main.focuses.length, 0);
  assert.equal(context.storageCalls, 0);
  assert.ok(context.timers.peak <= 6, "phase and copy timers stay bounded across cycles");
  context.controller.finish(false);
  assert.equal(context.timers.pending.size, 0);
  assert.deepEqual(context.timers.clearedExpired, [], "fired timers leave the controller's set");
});

for (const [elapsed, phase] of [[0, "hearts"], [4000, "hands"], [8000, "together"],
  [16000, "ready"], [24000, "dissolve"]]) {
  test("Enter during " + phase + " cancels looping and all copy work after exactly 800ms", t => {
    const context = fixture(t);
    context.controller.play(true);
    advance(t, elapsed);
    assertGate(context, phase);
    const before = words(context);
    click(context);
    assert.equal(context.controller.enter(), false);
    assert.equal(context.dialog.dataset.leaving, "true");
    assert.equal(context.dialog.dataset.copyChanging, undefined);
    assert.equal(context.timers.pending.size, 1);
    const phases = [...context.flow.calls.phases];
    assert.equal(phases.at(-1), "reveal");
    advance(t, 799);
    assertGate(context, phase);
    advance(t, 1);
    assertReleased(context);
    assert.equal(context.document.activeElement, context.main);
    advance(t, 84000);
    assert.deepEqual(context.flow.calls.phases, phases);
    assert.deepEqual(words(context), before);
    assert.equal(context.dialog.closeCalls, 1);
    assert.deepEqual(context.flow.calls.starts, [false]);
    assert.equal(context.flow.calls.stops, 1);
    assert.equal(context.timers.pending.size, 0);
    assert.deepEqual(context.timers.clearedExpired, []);
  });
}

test("copy changes after its 650ms fade, survives dissolve, then resets at the loop seam", t => {
  const context = fixture(t);
  context.controller.play();
  const hearts = words(context);
  advance(t, 4000);
  assertGate(context, "hands");
  assert.equal(context.dialog.dataset.copyChanging, "true");
  advance(t, 649);
  assert.deepEqual(words(context), hearts);
  advance(t, 1);
  const hands = words(context);
  assert.notDeepEqual(hands, hearts);
  assert.equal(context.dialog.dataset.copyChanging, undefined);
  advance(t, 3350);
  assertGate(context, "together");
  assert.equal(context.dialog.dataset.copyChanging, "true");
  advance(t, 649);
  assert.deepEqual(words(context), hands);
  advance(t, 1);
  const together = words(context);
  assert.notDeepEqual(together, hands);
  advance(t, 15350);
  assertGate(context, "dissolve");
  assert.deepEqual(words(context), together);
  assert.equal(context.dialog.dataset.copyChanging, undefined);
  advance(t, 3999);
  assert.deepEqual(words(context), together);
  advance(t, 1);
  assertGate(context, "hearts");
  assert.deepEqual(words(context), hearts);
  assert.equal(context.dialog.dataset.copyChanging, undefined);
});

for (const action of ["skip", "Escape"]) {
  test(action + " replaces old timers with one 8s hold and 4s dissolve before looping", t => {
    const context = fixture(t);
    context.controller.play();
    advance(t, 4000);
    assert.equal(context.dialog.dataset.copyChanging, "true");
    skip(context, action);
    assertGate(context, "ready");
    const ready = words(context);
    assert.equal(context.dialog.dataset.copyChanging, undefined);
    advance(t, 7000);
    assertGate(context, "ready");
    assert.deepEqual(words(context), ready, "cancelled copy fades cannot overwrite ready");
    skip(context, action);
    assert.equal(context.timers.pending.size, 2);
    advance(t, 7999);
    assertGate(context, "ready");
    advance(t, 1);
    assertGate(context, "dissolve");
    advance(t, 3999);
    assertGate(context, "dissolve");
    advance(t, 1);
    assertGate(context, "hearts");
    assert.equal(context.document.activeElement, context.dialog.nodes[".entrance-enter"]);
    assert.deepEqual(context.flow.calls.starts, [false]);
    assert.equal(context.flow.calls.stops, 0);
    assert.equal(context.dialog.closeCalls, 0);
    assert.deepEqual(context.timers.clearedExpired, []);
  });
}

test("static motion never loops; re-enabling motion starts with the full ready hold", t => {
  const context = fixture(t, { motion: "off" });
  context.controller.play(true);
  advance(t, 84000);
  assertGate(context, "ready");
  assert.equal(context.timers.pending.size, 0);
  assert.deepEqual(context.flow.calls.phases, ["ready"]);
  assert.deepEqual(context.flow.calls.starts, [true]);
  motion(context, "on");
  advance(t, 7999);
  assertGate(context, "ready");
  advance(t, 1);
  assertGate(context, "dissolve");
  advance(t, 4000);
  assertGate(context, "hearts");
  motion(context, "off");
  motion(context, "off");
  const phases = [...context.flow.calls.phases];
  advance(t, 84000);
  assertGate(context, "ready");
  assert.deepEqual(context.flow.calls.phases, phases);
  assert.deepEqual(context.flow.calls.starts, [true, false, true]);
  assert.equal(context.timers.pending.size, 0);
  assert.deepEqual(context.timers.clearedExpired, []);
});

for (const reason of ["visibility", "pagehide"]) {
  test(reason + " pauses every timer and resumes from ready without catching up", t => {
    const context = fixture(t);
    context.controller.play();
    advance(t, 25000);
    assertGate(context, "dissolve");
    visibility(context, reason, true);
    visibility(context, reason, true);
    assertGate(context, "ready");
    assert.equal(context.timers.pending.size, 0);
    const phases = [...context.flow.calls.phases];
    advance(t, 120000);
    assertGate(context, "ready");
    assert.deepEqual(context.flow.calls.phases, phases);
    assert.equal(context.flow.calls.stops, 1);
    assert.deepEqual(context.flow.calls.starts, [false]);
    visibility(context, reason, false);
    assertGate(context, "ready");
    assert.deepEqual(context.flow.calls.starts, [false, false]);
    advance(t, 7999);
    assertGate(context, "ready");
    advance(t, 1);
    assertGate(context, "dissolve");
    advance(t, 4000);
    assertGate(context, "hearts");
    assert.equal(context.flow.calls.starts.length, 2);
    assert.equal(context.dialog.closeCalls, 0);
    assert.deepEqual(context.timers.clearedExpired, []);
  });
}
