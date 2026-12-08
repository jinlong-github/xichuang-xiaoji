import test from "node:test";
import assert from "node:assert/strict";
import { fixture, assertGate, assertReleased, click, motion } from "./entrance-fixture.mjs";

function words(context) {
  return ["h2", ".entrance-caption"].map(selector => context.dialog.nodes[selector].textContent);
}

test("a single 12.4s trailer freezes without navigating or keeping timers alive", t => {
  const context = fixture(t);
  assert.equal(context.controller.play(true), true);
  const steps = [[2200, "hearts", "meet"], [2500, "meet", "hands"],
    [2700, "hands", "together"], [2900, "together", "finale"], [2100, "finale", "ready"]];
  const opening = words(context);
  for (const [duration, phase, next] of steps) {
    assertGate(context, phase);
    t.mock.timers.tick(duration - 1);
    assertGate(context, phase);
    t.mock.timers.tick(1);
    assertGate(context, next);
  }
  assert.notDeepEqual(words(context), opening);
  assert.equal(words(context)[0], "西窗小记");
  t.mock.timers.tick(84000);
  assertGate(context, "ready");
  assert.equal(context.dialog.dataset.copyChanging, undefined);
  assert.deepEqual(context.flow.calls.phases, ["hearts", "meet", "hands", "together", "finale", "ready"]);
  assert.deepEqual(context.flow.calls.starts, [false]);
  assert.equal(context.flow.calls.stops, 1);
  assert.equal(context.dialog.closeCalls, 0);
  assert.equal(context.main.focuses.length, 0);
  assert.equal(context.timers.pending.size, 0);
  assert.deepEqual(context.timers.clearedExpired, []);
});

for (const [elapsed, phase] of [[0, "hearts"], [2200, "meet"], [4700, "hands"], [7400, "together"],
  [10300, "finale"], [12400, "ready"]]) {
  test("Enter during " + phase + " closes after the same 800ms transition", t => {
    const context = fixture(t);
    context.controller.play(true);
    t.mock.timers.tick(elapsed);
    assertGate(context, phase);
    const before = words(context);
    click(context);
    assert.equal(context.controller.enter(), false);
    assert.equal(context.dialog.dataset.copyChanging, undefined);
    assert.equal(context.timers.pending.size, 1);
    const phases = [...context.flow.calls.phases];
    assert.equal(phases.at(-1), "reveal");
    t.mock.timers.tick(799);
    assertGate(context, phase);
    t.mock.timers.tick(1);
    assertReleased(context);
    assert.equal(context.document.activeElement, context.main);
    t.mock.timers.tick(84000);
    assert.deepEqual(context.flow.calls.phases, phases);
    assert.deepEqual(words(context), before);
    assert.equal(context.dialog.closeCalls, 1);
    assert.deepEqual(context.flow.calls.starts, [false]);
    assert.equal(context.flow.calls.stops, 1);
    assert.equal(context.timers.pending.size, 0);
    assert.deepEqual(context.timers.clearedExpired, []);
  });
}

test("the transitional caption changes only after the 220ms fade", t => {
  const context = fixture(t);
  context.controller.play();
  const opening = words(context);
  t.mock.timers.tick(2200);
  assertGate(context, "meet");
  assert.equal(context.dialog.dataset.copyChanging, "true");
  t.mock.timers.tick(219);
  assert.deepEqual(words(context), opening);
  t.mock.timers.tick(1);
  assert.notDeepEqual(words(context), opening);
  assert.equal(context.dialog.dataset.copyChanging, undefined);
});

for (const action of ["skip", "Escape", "motion", "hidden", "pagehide"]) {
  test(action + " cancels all drawing and stale copy work until deliberate replay", t => {
    const context = fixture(t);
    context.controller.play();
    t.mock.timers.tick(2200);
    assert.equal(context.dialog.dataset.copyChanging, "true");
    if (action === "skip") click(context, "skip");
    if (action === "Escape") {
      context.dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    }
    if (action === "motion") {
      motion(context, "off");
      motion(context, "on");
    }
    if (action === "hidden") {
      context.document.hidden = true;
      context.document.dispatchEvent(new Event("visibilitychange"));
      context.document.hidden = false;
      context.document.dispatchEvent(new Event("visibilitychange"));
    }
    if (action === "pagehide") {
      context.window.dispatchEvent(new Event("pagehide"));
      context.window.dispatchEvent(new Event("pageshow"));
    }
    assertGate(context, "ready");
    const settled = words(context);
    t.mock.timers.tick(84000);
    assert.deepEqual(words(context), settled);
    assert.equal(context.dialog.dataset.copyChanging, undefined);
    assert.equal(context.timers.pending.size, 0);
    assert.equal(context.dialog.closeCalls, 0);
    assert.ok(context.flow.calls.phases.every((phase, i) => i === 0 || phase !== "hearts"));
    assert.equal(context.flow.calls.stops, 1);
    context.controller.finish();
    assert.equal(context.controller.play(), true);
    assertGate(context, "hearts");
    assert.deepEqual(context.flow.calls.starts, [false, false]);
  });
}
