import test from "node:test";
import assert from "node:assert/strict";
import { spherePoints, projectPoint, planetPage } from "../demo/planet-model.js";
import { chooseJunqi, gameStatus, matchCanPlay } from "../demo/online-board.js";

test("planet coordinates lie on the unit sphere", () => {
  for (const count of [0, 1, 24, 100]) {
    const points = spherePoints(count);
    assert.equal(points.length, count);
    for (const p of points) assert.ok(Math.abs(p.x ** 2 + p.y ** 2 + p.z ** 2 - 1) < 1e-10);
  }
});

test("rotation preserves depth and keeps projected dots within the sphere", () => {
  for (const point of spherePoints(24)) {
    for (const yaw of [-3, 0, 1, 3]) {
      const p = projectPoint(point, yaw, .4);
      assert.ok(p.x >= 8 && p.x <= 92 && p.y >= 8 && p.y <= 92);
      assert.ok(Math.abs(p.depth) <= 1.000001);
      assert.ok(p.scale >= .699999 && p.scale <= 1.000001);
    }
  }
  assert.equal(projectPoint({ x: 0, y: 0, z: 1 }, Math.PI, 0).depth, -1);
});

test("pagination exposes every record and clamps out-of-range pages", () => {
  const notes = Array.from({ length: 49 }, (_, i) => i);
  assert.deepEqual([0, 1, 2].flatMap(i => planetPage(notes, i).notes), notes);
  assert.equal(planetPage(notes, 99).page, 2);
  assert.equal(planetPage([], -5).pages, 1);
});

test("online board selection never requires hidden ranks", () => {
  const board = { board: Array(50).fill(null), camps: ["red", "blue"], turn: 0 };
  board.board[0] = { faceUp: false };
  board.board[5] = { faceUp: true, team: "red", kind: "engineer" };
  assert.deepEqual(chooseJunqi(board, null, 0).action, { action: "flip", index: 0 });
  assert.equal(chooseJunqi(board, null, 5).selected, 5);
  assert.deepEqual(chooseJunqi(board, 5, 6).action, { action: "move", from: 5, to: 6 });
});

test("online board respects membership, turn, busy and resignation", () => {
  const match = { ready: true, seat: 0, game: { board: { turn: 1, winner: 0 },
    resigned: null, finished: false } };
  assert.equal(matchCanPlay(match, "gomoku", { editable: true, busy: false }), true);
  assert.equal(matchCanPlay(match, "gomoku", { editable: true, busy: true }), false);
  assert.equal(matchCanPlay(match, "gomoku", { editable: false, busy: false }), false);
  match.game.finished = true;
  match.game.resigned = 1;
  assert.equal(gameStatus(match, "gomoku")[1], "Partner resigned; you win");
});
