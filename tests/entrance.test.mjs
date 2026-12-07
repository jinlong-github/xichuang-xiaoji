import test from "node:test";
import assert from "node:assert/strict";
import { shouldPlayEntrance } from "../demo/entrance.js";
import { Element, fixture, assertGate, assertReleased, click, motion }
  from "./entrance-fixture.mjs";

test("only the home URL qualifies; motion and remembered sessions do not bypass the gate", () => {
  for (const hash of ["", "#home"]) assert.equal(shouldPlayEntrance(hash), true);
  for (const hash of ["#main", "#album", "#account?invite=token", "#desk", "#memory-timeline",
    "#timeline", "#games", "#unknown", "#home?return=account"]) {
    assert.equal(shouldPlayEntrance(hash), false, hash);
  }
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
    t.mock.timers.tick(1000);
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
  t.mock.timers.tick(1000);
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

test("changing motion preserves the gate and resumes ambience from ready", t => {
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
  t.mock.timers.tick(1000);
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
    t.mock.timers.tick(4000);
    assert.equal(context.dialog.dataset.copyChanging, "true");
    const title = context.dialog.nodes.h2.textContent;
    if (cleanup === "native-close") context.dialog.close();
    else context.controller.finish(false);
    assertReleased(context);
    const phases = [...context.flow.calls.phases];
    t.mock.timers.tick(60000);
    assert.deepEqual(context.flow.calls.phases, phases);
    assert.equal(context.flow.calls.stops, 1);
    assert.equal(context.opener.focuses.length, 0);
    assert.equal(context.dialog.nodes.h2.textContent, title);
    assert.equal(context.dialog.dataset.copyChanging, undefined);
    assert.equal(context.timers.pending.size, 0);
    assert.deepEqual(context.timers.clearedExpired, []);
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
  t.mock.timers.tick(4000);
  assert.equal(context.dialog.dataset.copyChanging, "true");
  context.controller.dispose();
  context.controller.dispose();
  assertReleased(context);
  assert.equal(context.flow.calls.stops, 1);
  assert.equal(context.flow.calls.disposals, 1);
  context.dialog.isConnected = true;
  assert.equal(context.controller.play(), false);
  context.window.dispatchEvent(new Event("pageshow"));
  motion(context, "on");
  t.mock.timers.tick(60000);
  assertReleased(context);
  assert.equal(context.opener.focuses.length, 0);
  assert.equal(context.dialog.dataset.copyChanging, undefined);
  assert.equal(context.timers.pending.size, 0);
  assert.deepEqual(context.timers.clearedExpired, []);
});

test("each new home mount opens despite blocked storage and static preference", t => {
  const context = fixture(t, { mount: true, motion: "off", boot: "waiting" });
  const first = context.mount();
  assert.equal(context.document.body.children.length, 0);
  assertReleased(context);
  assert.equal(context.mount(), undefined);
  context.frames.flush();
  assert.equal(context.dialog.attributes.get("closedby"), "none");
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
    assert.equal(context.document.body.children.length, 0);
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
    assert.equal(context.document.body.children.length, 0);
    assert.equal(context.root.dataset.entranceBoot, boot === "waiting" ? "entered" : boot);
    context.replay.dispatchEvent(new Event("click"));
    assertGate(context, "hearts");
  });
}
