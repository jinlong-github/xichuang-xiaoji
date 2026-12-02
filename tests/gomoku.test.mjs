import test from "node:test";
import assert from "node:assert/strict";
import { createGomoku, placeGomoku, undoGomoku } from "../demo/gomoku.js";

const index = (row, column) => row * 15 + column;

function blackSequence(points, filler = [0, 2, 4, 6, 8, 10]) {
  let state = createGomoku();
  for (let turn = 0; turn < points.length; turn++) {
    state = placeGomoku(state, points[turn]);
    if (turn < points.length - 1) state = placeGomoku(state, filler[turn]);
  }
  return state;
}

test("Gomoku starts black on a 15 by 15 board and never mutates earlier positions", () => {
  const empty = createGomoku();
  const black = placeGomoku(empty, 112);
  const white = placeGomoku(black, 113);
  assert.equal(empty.cells.length, 225);
  assert.ok(empty.cells.every(value => value === 0));
  assert.deepEqual(white.moves, [{ index: 112, player: 1 }, { index: 113, player: 2 }]);
  assert.equal(black.cells[113], 0);
  assert.equal(white.turn, 1);
});

test("occupied cells and invalid coordinates do not consume a turn", () => {
  const state = placeGomoku(createGomoku(), 112);
  for (const invalid of [-1, 225, 1.2, NaN, "113", undefined, 112]) {
    assert.equal(placeGomoku(state, invalid), state);
  }
  assert.equal(state.turn, 2);
  assert.equal(state.moves.length, 1);
});

test("five stones win in all four directions, including runs reaching the board edge", () => {
  const lines = [
    [0, 1, 2, 3, 4].map(n => index(14, n)),
    [0, 1, 2, 3, 4].map(n => index(n + 10, 14)),
    [0, 1, 2, 3, 4].map(n => index(n + 10, n + 10)),
    [0, 1, 2, 3, 4].map(n => index(n + 10, 4 - n))
  ];
  for (const line of lines) {
    const state = blackSequence(line);
    assert.equal(state.winner, 1);
    assert.equal(state.line.length, 5);
    assert.deepEqual([...state.line].sort((a, b) => a - b), [...line].sort((a, b) => a - b));
    assert.equal(placeGomoku(state, 100), state);
  }
});

test("white can win and the winning move takes precedence over further play", () => {
  let state = createGomoku();
  for (let column = 0; column < 5; column++) {
    state = placeGomoku(state, column * 2);
    state = placeGomoku(state, index(7, column));
  }
  assert.equal(state.winner, 2);
  assert.equal(state.drawn, false);
  assert.equal(placeGomoku(state, 100), state);
});

test("row boundaries never wrap into a false horizontal five", () => {
  const state = blackSequence([13, 14, 15, 16, 17], [75, 77, 79, 81]);
  assert.equal(state.winner, 0);
  assert.deepEqual(state.line, []);
});

test("filling a gap between three and two stones wins with an overline of six", () => {
  const line = [0, 1, 2, 4, 5, 3].map(column => index(7, column));
  const state = blackSequence(line);
  assert.equal(state.winner, 1);
  assert.equal(state.line.length, 6);
});

test("undo removes the last stone, reopens a finished game and restores the correct turn", () => {
  const state = blackSequence([0, 1, 2, 3, 4].map(column => index(7, column)));
  const previous = undoGomoku(state);
  assert.equal(previous.winner, 0);
  assert.equal(previous.turn, 1);
  assert.equal(previous.cells[index(7, 4)], 0);
  assert.equal(previous.moves.length, state.moves.length - 1);
  assert.equal(state.winner, 1);
  assert.equal(placeGomoku(previous, index(7, 4)).winner, 1);
  const empty = createGomoku();
  assert.equal(undoGomoku(empty), empty);
});

test("a full board without five is a draw and undo resumes the final turn", () => {
  const positions = [[], []];
  for (let row = 0; row < 15; row++) {
    for (let column = 0; column < 15; column++) {
      positions[(row + 2 * column) % 4 < 2 ? 0 : 1].push(index(row, column));
    }
  }
  let state = createGomoku();
  for (let turn = 0; turn < 225; turn++) {
    state = placeGomoku(state, positions[turn % 2][Math.floor(turn / 2)]);
    assert.equal(state.winner, 0);
  }
  assert.equal(state.moves.length, 225);
  assert.equal(state.drawn, true);
  assert.equal(placeGomoku(state, 0), state);
  const previous = undoGomoku(state);
  assert.equal(previous.drawn, false);
  assert.equal(previous.turn, 1);
  assert.equal(previous.cells.filter(value => !value).length, 1);
});
