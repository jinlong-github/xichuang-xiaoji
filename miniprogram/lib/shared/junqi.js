// Generated from demo/junqi.js. Do not edit.
const junqiKinds = Object.freeze({
  commander: { name: "司令", english: "Commander", short: "Cmdr", rank: 9, count: 1 },
  general: { name: "军长", english: "General", short: "Gen", rank: 8, count: 1 },
  division: { name: "师长", english: "Division", short: "Div", rank: 7, count: 2 },
  brigade: { name: "旅长", english: "Brigade", short: "Brig", rank: 6, count: 2 },
  regiment: { name: "团长", english: "Regiment", short: "Reg", rank: 5, count: 2 },
  battalion: { name: "营长", english: "Battalion", short: "Bn", rank: 4, count: 2 },
  company: { name: "连长", english: "Company", short: "Coy", rank: 3, count: 3 },
  platoon: { name: "排长", english: "Platoon", short: "Plt", rank: 2, count: 3 },
  engineer: { name: "工兵", english: "Engineer", short: "Eng", rank: 1, count: 3 },
  mine: { name: "地雷", english: "Mine", short: "Mine", rank: 0, count: 3 },
  bomb: { name: "炸弹", english: "Bomb", short: "Bomb", rank: 0, count: 2 },
  flag: { name: "军旗", english: "Flag", short: "Flag", rank: 0, count: 1 }
});

function newJunqi(random = Math.random) {
  const board = [];
  for (const team of ["red", "blue"]) {
    for (const [kind, definition] of Object.entries(junqiKinds)) {
      for (let i = 0; i < definition.count; i++) board.push({ team, kind, faceUp: false });
    }
  }
  for (let i = board.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))));
    [board[i], board[j]] = [board[j], board[i]];
  }
  return { board, turn: 0, camps: [null, null], winner: null, reason: null,
    moves: 0, quietMoves: 0, history: [], last: null };
}

function junqiMovable(piece) {
  return Boolean(piece?.faceUp && !["mine", "flag"].includes(piece.kind));
}

function adjacent(index) {
  const row = Math.floor(index / 5);
  const col = index % 5;
  return [[row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]]
    .filter(([r, c]) => r >= 0 && r < 10 && c >= 0 && c < 5)
    .map(([r, c]) => r * 5 + c);
}

function junqiTargets(state, index) {
  const piece = state.board[index];
  if (state.reason || !junqiMovable(piece) || piece.team !== state.camps[state.turn]) return [];
  return adjacent(index).filter(target => {
    const defender = state.board[target];
    return !defender || (defender.faceUp && defender.team !== piece.team);
  });
}

function junqiHasActions(state) {
  if (state.reason) return false;
  if (state.board.some(piece => piece && !piece.faceUp)) return true;
  return state.board.some((_, index) => junqiTargets(state, index).length > 0);
}

function invalid(state, error) {
  return { state, error };
}

function finish(previous, board, event, captures, camps = previous.camps) {
  const state = { ...previous, board, camps, turn: 1 - previous.turn,
    moves: previous.moves + 1, last: event,
    history: [...previous.history, event].slice(-12),
    quietMoves: captures || event.type === "flip" ? 0 : previous.quietMoves + 1 };
  if (event.flag) {
    state.winner = previous.turn;
    state.reason = "flag";
  } else if (!junqiHasActions(state)) {
    state.winner = previous.turn;
    state.reason = "blocked";
  } else if (state.quietMoves >= 80) {
    state.reason = "draw";
  }
  return { state, error: null };
}

function flipJunqi(state, index) {
  if (state.reason) return invalid(state, "finished");
  if (!Number.isInteger(index) || index < 0 || index >= 50) return invalid(state, "cell");
  const piece = state.board[index];
  if (!piece || piece.faceUp) return invalid(state, "revealed");
  const board = state.board.slice();
  board[index] = { ...piece, faceUp: true };
  let camps = state.camps;
  if (!camps[0]) {
    camps = [];
    camps[state.turn] = piece.team;
    camps[1 - state.turn] = piece.team === "red" ? "blue" : "red";
  }
  return finish(state, board, { type: "flip", to: index, player: state.turn,
    piece: board[index] }, false, camps);
}

function battle(attacker, defender) {
  if (attacker.kind === "bomb" || defender.kind === "bomb") return "both";
  if (defender.kind === "flag") return "attacker";
  if (defender.kind === "mine") return attacker.kind === "engineer" ? "attacker" : "defender";
  const difference = junqiKinds[attacker.kind].rank - junqiKinds[defender.kind].rank;
  return difference === 0 ? "both" : difference > 0 ? "attacker" : "defender";
}

function moveJunqi(state, from, to) {
  if (state.reason) return invalid(state, "finished");
  if (!Number.isInteger(from) || !Number.isInteger(to)) return invalid(state, "cell");
  if (!junqiTargets(state, from).includes(to)) return invalid(state, "move");
  const attacker = state.board[from];
  const defender = state.board[to];
  const result = defender ? battle(attacker, defender) : "move";
  const board = state.board.slice();
  board[from] = null;
  board[to] = result === "defender" ? defender : result === "both" ? null : attacker;
  const event = { type: "move", from, to, player: state.turn, piece: attacker,
    defender, result, flag: defender?.kind === "flag" };
  return finish(state, board, event, Boolean(defender));
}

module.exports = {
  junqiKinds,
  newJunqi,
  junqiMovable,
  junqiTargets,
  junqiHasActions,
  flipJunqi,
  moveJunqi
};
