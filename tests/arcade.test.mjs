import test from "node:test";
import assert from "node:assert/strict";
import { deal, playArcade, dailyBest, dailyResult } from "../demo/arcade-model.js";
import { beijingDay } from "../demo/story-time.js";

test("deals are repeatable across devices and roll over at Beijing midnight", () => {
  const before = beijingDay(new Date("2026-12-31T15:59:59Z"));
  const after = beijingDay(new Date("2026-12-31T16:00:00Z"));
  assert.equal(after, "2027-01-01");
  for (const id of ["pairs", "lights", "slide"]) {
    const initial = deal(id, before);
    assert.deepEqual(initial, deal(id, before));
    assert.notDeepEqual(initial.cells, deal(id, after).cells);
    for (const bad of [-1, 0.5, "1", initial.cells.length]) {
      assert.equal(playArcade(initial, bad), initial);
    }
  }
});

test("matches keep the turn; a miss is visible until the next flip, then yields control", () => {
  const initial = deal("pairs", "example");
  const first = playArcade(initial, 0);
  assert.equal(playArcade(first, 0), first);
  const other = first.cells.findIndex(v => v !== first.cells[0]);
  const miss = playArcade(first, other);
  assert.deepEqual(miss.open, [0, other]);
  assert.equal(miss.turn, 1);
  assert.deepEqual(playArcade(miss, other).open, [other]);
  let state = miss;
  for (let face = 0; face < 6; face++) {
    const a = state.cells.indexOf(face), b = state.cells.lastIndexOf(face);
    assert.notEqual(a, b);
    state = playArcade(playArcade(state, a), b);
    assert.equal(playArcade(state, a), state);
  }
  assert.equal(state.won, true);
  assert.deepEqual(state.scores, [0, 6]);
  assert.equal(state.steps, 7);
  assert.deepEqual(initial.open, []);
});

test("all nine-window deals have reversible cross moves and a working hint path", () => {
  for (let seed = 0; seed < 500; seed++) {
    const initial = deal("lights", seed);
    assert.ok(!initial.cells.every(Boolean));
    const next = playArcade(initial, 2);
    const changed = next.cells.flatMap((v, i) => initial.cells[i] === v ? [] : [i]);
    assert.deepEqual(changed, [1, 2, 5]);
    assert.deepEqual(playArcade(next, 2).cells, initial.cells);
    const solved = next.solution.reduce(playArcade, next);
    assert.ok(solved.won && solved.cells.every(Boolean));
    assert.equal(playArcade(solved, 0), solved);
  }
});

test("slider permutations have even inversion parity, cannot wrap rows and stop at goal", () => {
  const goal = [1, 2, 3, 4, 5, 6, 7, 8, 0];
  for (let seed = 0; seed < 500; seed++) {
    const { cells } = deal("slide", seed);
    assert.deepEqual([...cells].sort(), [...goal].sort());
    assert.notDeepEqual(cells, goal);
    const tiles = cells.filter(Boolean);
    let inversions = 0;
    tiles.forEach((n, i) => { inversions += tiles.slice(i + 1).filter(m => m < n).length; });
    assert.equal(inversions % 2, 0);
  }
  const state = { ...deal("slide", 1), cells: [1, 2, 3, 4, 5, 6, 7, 0, 8] };
  const edge = playArcade(state, 6);
  assert.equal(playArcade(edge, 5), edge);
  assert.equal(playArcade(edge, 6), edge);
  const won = playArcade(state, 8);
  assert.deepEqual(won.cells, goal);
  assert.equal(won.won, true);
  assert.equal(playArcade(won, 7), won);
});

test("one local record per game; stale tabs, invalid JSON and blocked storage are safe", () => {
  const data = new Map();
  const store = () => ({ getItem: key => data.get(key), setItem: (k, v) => data.set(k, v) });
  const best = (day, score) => dailyBest("slide", day, score, store);
  assert.equal(best("2026-01-01", 12), 12);
  assert.equal(best("2026-01-01", 21), 12);
  assert.equal(best("2026-01-01", 10), 10);
  assert.equal(best("2026-01-02"), null);
  assert.equal(best("2026-01-02", 42), 42);
  assert.equal(best("2026-01-01", 8), null);
  assert.equal(best("2026-01-02"), 42);
  assert.equal(dailyBest("pairs", "2026-01-02", null, store), null);
  assert.equal(data.size, 1);
  data.set([...data.keys()][0], "!");
  assert.equal(best("2026-01-02", 8), 8);
  assert.equal(dailyBest("pairs", "2026-01-02", 10, () => { throw Error(); }), null);
});


test("only completed daily puzzles share current steps and the original challenge date", () => {
  const lights = { ...deal("lights", 1), won: true, steps: 5, name: "PRIVATE" };
  assert.deepEqual(dailyResult(lights, "2026-12-31", true), [
    "小窗点灯 · 2026-12-31（北京时间） · 5 步 · 使用了提示",
    "Window lights · 2026-12-31 (Beijing time) · 5 moves · Used a hint"
  ]);
  assert.doesNotMatch(dailyResult(lights, "2026-12-31", false)[0], /提示/);
  const slide = { id: "slide", won: true, steps: 19 };
  assert.match(dailyResult(slide, "2026-12-31", false)[0], /数字归家.+19 步$/);
  assert.equal(dailyResult(lights, null, true), null);
  assert.equal(dailyResult({ ...lights, won: false }, "2026-12-31", true), null);
  assert.equal(dailyResult({ ...lights, id: "pairs" }, "2026-12-31", false), null);
});
