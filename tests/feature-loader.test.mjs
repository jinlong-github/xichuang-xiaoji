import test from "node:test";
import assert from "node:assert/strict";
import { lazyModule } from "../demo/feature-loader.js";

test("lazy features share a load and retry failures without duplicate work", async () => {
  let calls = 0;
  const feature = lazyModule(() => {
    if (++calls === 1) throw Error("network");
    return { ready: true };
  });
  const first = feature();
  assert.equal(first, feature());
  await assert.rejects(first, /network/);
  const next = feature();
  assert.equal(next, feature());
  assert.deepEqual(await next, { ready: true });
  assert.equal(calls, 2);
});
