import test from "node:test";
import assert from "node:assert/strict";
import { newJunqi, flipJunqi, moveJunqi, junqiTargets, junqiHasActions } from "../demo/junqi.js";

function piece(kind, team = "red", faceUp = true) {
  return { kind, team, faceUp };
}

function position(pieces, extras = {}) {
  const state = newJunqi(() => .25);
  state.board = Array(50).fill(null);
  state.camps = ["red", "blue"];
  for (const [index, value] of Object.entries(pieces)) state.board[Number(index)] = value;
  return { ...state, ...extras };
}

test("a new army flip board has 25 concealed pieces for each camp", () => {
  const state = newJunqi(() => .5);
  assert.equal(state.board.length, 50);
  for (const team of ["red", "blue"]) {
    const army = state.board.filter(piece => piece.team === team);
    assert.equal(army.length, 25);
    assert.equal(army.filter(piece => piece.kind === "mine").length, 3);
    assert.equal(army.filter(piece => piece.kind === "flag").length, 1);
    assert.equal(army.filter(piece => piece.kind === "bomb").length, 2);
    assert.ok(army.every(piece => !piece.faceUp));
  }
  assert.deepEqual(state.camps, [null, null]);
});

test("the very first reveal assigns its color even when it is a flag", () => {
  const state = newJunqi(() => .5);
  const index = state.board.findIndex(piece => piece.team === "blue" && piece.kind === "flag");
  const result = flipJunqi(state, index);
  assert.equal(result.error, null);
  assert.deepEqual(result.state.camps, ["blue", "red"]);
  assert.equal(result.state.turn, 1);
  assert.equal(result.state.moves, 1);
  assert.equal(result.state.board[index].faceUp, true);
  assert.equal(state.board[index].faceUp, false);
  assert.deepEqual(state.camps, [null, null]);
});

test("reveals consume a turn and never change camps after the initial reveal", () => {
  const first = flipJunqi(newJunqi(() => .3), 0).state;
  const camps = first.camps.slice();
  const second = flipJunqi(first, 1);
  assert.equal(second.state.turn, 0);
  assert.deepEqual(second.state.camps, camps);
  assert.equal(flipJunqi(second.state, 1).error, "revealed");
  assert.equal(flipJunqi(second.state, -1).error, "cell");
  assert.equal(flipJunqi(second.state, 50).error, "cell");
  assert.equal(flipJunqi(second.state, .5).error, "cell");
});

test("moves are orthogonal single steps without wrapping across rows", () => {
  const state = position({ 4: piece("engineer"), 49: piece("engineer", "blue") });
  assert.deepEqual(junqiTargets(state, 4).sort((a, b) => a - b), [3, 9]);
  for (const target of [5, 8, 14, -1, 50]) {
    const result = moveJunqi(state, 4, target);
    assert.equal(result.error, "move");
    assert.equal(result.state, state);
  }
  const moved = moveJunqi(state, 4, 9).state;
  assert.equal(moved.turn, 1);
  assert.equal(moved.board[4], null);
  assert.equal(moved.board[9].kind, "engineer");
  assert.equal(state.board[4].kind, "engineer");
});

test("covered pieces, friendly pieces and the wrong side cannot be attacked or moved", () => {
  const state = position({ 11: piece("commander"), 10: piece("engineer"),
    12: piece("flag", "blue", false), 16: piece("engineer", "blue") });
  assert.deepEqual(junqiTargets(state, 11).sort((a, b) => a - b), [6, 16]);
  assert.equal(moveJunqi(state, 11, 10).error, "move");
  assert.equal(moveJunqi(state, 11, 12).error, "move");
  assert.equal(moveJunqi(state, 16, 21).error, "move");
  assert.equal(moveJunqi(state, 12, 13).error, "move");
});

test("ordinary battles compare ranks and equal ranks eliminate both pieces", () => {
  const pairs = [["commander", "general", "commander"],
    ["engineer", "platoon", "platoon"], ["regiment", "regiment", null]];
  for (const [attacker, defender, survivor] of pairs) {
    const state = position({ 0: piece(attacker), 1: piece(defender, "blue"),
      49: piece("engineer", "blue") });
    const result = moveJunqi(state, 0, 1);
    assert.equal(result.error, null);
    assert.equal(result.state.board[0], null);
    assert.equal(result.state.board[1]?.kind || null, survivor);
    assert.equal(result.state.quietMoves, 0);
  }
});

test("bombs eliminate both pieces regardless of attack direction", () => {
  for (const [attacker, defender] of [["bomb", "commander"], ["commander", "bomb"],
    ["bomb", "mine"], ["bomb", "bomb"]]) {
    const state = position({ 0: piece(attacker), 1: piece(defender, "blue"),
      49: piece("engineer", "blue") });
    const result = moveJunqi(state, 0, 1);
    assert.equal(result.state.board[0], null);
    assert.equal(result.state.board[1], null);
    assert.equal(result.state.last.result, "both");
  }
});

test("only engineers defuse mines while flags and mines never move", () => {
  for (const kind of ["engineer", "commander"]) {
    const state = position({ 0: piece(kind), 1: piece("mine", "blue"),
      49: piece("engineer", "blue") });
    const result = moveJunqi(state, 0, 1).state;
    assert.equal(result.board[1].kind, kind === "engineer" ? "engineer" : "mine");
    assert.equal(result.board[1].team, kind === "engineer" ? "red" : "blue");
  }
  const state = position({ 0: piece("flag"), 5: piece("mine"), 49: piece("engineer", "blue") });
  assert.deepEqual(junqiTargets(state, 0), []);
  assert.deepEqual(junqiTargets(state, 5), []);
  assert.equal(moveJunqi(state, 0, 1).error, "move");
  assert.equal(moveJunqi(state, 5, 6).error, "move");
});

test("capturing the flag wins immediately, including a bomb attack", () => {
  for (const kind of ["engineer", "bomb"]) {
    const state = position({ 0: piece(kind), 1: piece("flag", "blue"),
      49: piece("commander", "blue") });
    const result = moveJunqi(state, 0, 1).state;
    assert.equal(result.reason, "flag");
    assert.equal(result.winner, 0);
    assert.equal(moveJunqi(result, 49, 44).error, "finished");
    assert.equal(flipJunqi(result, 20).error, "finished");
  }
});

test("hidden pieces keep play available and no legal action loses after they are gone", () => {
  const hidden = position({ 0: piece("flag"), 49: piece("flag", "blue", false) });
  assert.equal(junqiHasActions(hidden), true);
  const state = position({ 0: piece("commander"), 1: piece("engineer", "blue"),
    49: piece("flag", "blue") });
  const result = moveJunqi(state, 0, 1).state;
  assert.equal(result.reason, "blocked");
  assert.equal(result.winner, 0);
});

test("80 quiet steps end as a draw without changing either camp's pieces", () => {
  let state = position({ 0: piece("engineer"), 1: piece("flag"),
    49: piece("engineer", "blue"), 48: piece("flag", "blue") });
  const loop = [[0, 5], [49, 44], [5, 0], [44, 49]];
  for (let i = 0; i < 80; i++) {
    const result = moveJunqi(state, ...loop[i % 4]);
    assert.equal(result.error, null);
    state = result.state;
    if (i < 79) assert.equal(state.reason, null);
  }
  assert.equal(state.reason, "draw");
  assert.equal(state.winner, null);
  assert.equal(state.board.filter(Boolean).length, 4);
  assert.equal(state.history.length, 12);
});

test("captures and reveals reset the quiet-move counter", () => {
  const state = position({ 0: piece("commander"), 1: piece("engineer", "blue"),
    49: piece("flag", "blue", false) }, { quietMoves: 79 });
  const capture = moveJunqi(state, 0, 1).state;
  assert.equal(capture.reason, null);
  assert.equal(capture.quietMoves, 0);
  const reveal = flipJunqi({ ...capture, quietMoves: 79 }, 49).state;
  assert.equal(reveal.quietMoves, 0);
});
