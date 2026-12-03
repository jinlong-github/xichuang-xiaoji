import test from "node:test";
import assert from "node:assert/strict";
import { ringVisibility, streamVisibility, ripplePoint, paintWater } from
  "../demo/entrance-water.js";

const desktop = { width: 1440, height: 900, mobile: false };
const portrait = { width: 390, height: 780, mobile: true };
const landscape = { width: 844, height: 390, mobile: true };

test("the heart is visible in the opening and dims around the figures afterward", () => {
  for (const layout of [desktop, portrait, landscape]) {
    const center = { x: layout.width / 2, y: layout.height * .5 };
    assert.equal(ringVisibility(layout, center, 1), 1);
    assert.ok(ringVisibility(layout, center, 0) < .1);
    for (const y of [.1, .95]) {
      assert.equal(ringVisibility(layout, { x: center.x, y: layout.height * y }, 1), 0);
    }
  }
});

test("incoming hearts fade to zero at both ends instead of teleporting", () => {
  assert.equal(streamVisibility(0), 0);
  assert.equal(streamVisibility(1), 0);
  assert.equal(streamVisibility(.5), 1);
  assert.ok(streamVisibility(.01) < .1);
  assert.ok(streamVisibility(.99) < .1);
});

test("water ripples stay in the lower scene and expand without crossing the viewport", () => {
  for (const layout of [desktop, portrait, landscape]) {
    const first = ripplePoint(layout, 0, 0);
    const last = ripplePoint(layout, 1, 0);
    assert.ok(last.x > first.x);
    for (let p = 0; p <= 1; p += .05) {
      for (let angle = 0; angle < 2 * Math.PI; angle += .1) {
        const { x, y } = ripplePoint(layout, p, angle, 41);
        assert.ok(x >= 0 && x <= layout.width);
        assert.ok(y > layout.height * .67 && y < layout.height * .86);
      }
    }
  }
});

function capture(layout, time, opacity) {
  const strokes = [];
  const context = {
    beginPath() {}, moveTo() {}, lineTo() {},
    stroke() { strokes.push(this.globalAlpha); }
  };
  paintWater(context, layout, time, opacity);
  return strokes;
}

test("water draw cost is bounded, opacity-controlled and deterministic across loops", () => {
  assert.deepEqual(capture(desktop, 0, 0), []);
  for (const layout of [desktop, portrait, landscape]) {
    for (const time of [0, 3, 28, 56, 84, 10000]) {
      const strokes = capture(layout, time, .4);
      assert.ok(strokes.length > 0 && strokes.length <= (layout.mobile ? 16 : 24));
      assert.ok(strokes.every(alpha => alpha >= 0 && alpha <= .4));
      assert.deepEqual(strokes, capture(layout, time, .4));
    }
  }
});
