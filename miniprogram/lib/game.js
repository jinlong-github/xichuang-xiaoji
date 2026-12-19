const { createGomoku, placeGomoku } = require("./shared/gomoku");
const { newJunqi, flipJunqi, moveJunqi, junqiKinds } = require("./shared/junqi");

function start(kind) { return kind === "gomoku" ? createGomoku() : newJunqi(); }

function junqiCell(piece, index) {
  if (!piece) return { index, name: "", style: "empty" };
  if (!piece.faceUp) return { index, name: "暗", style: "hidden" };
  return { index, name: junqiKinds[piece.kind]?.name || "", style: piece.team };
}

function boardView(kind, board) {
  if (!board) return [];
  return kind === "gomoku" ? board.cells.map((value, index) => ({
    index, name: "", style: value === 1 ? "black" : value === 2 ? "white" : "empty",
    line: board.line.includes(index)
  })) : board.board.map(junqiCell);
}

function action(kind, board, selected, index) {
  if (kind === "gomoku") return { action: "place", index };
  const piece = board.board[index];
  if (piece && !piece.faceUp) return { action: "flip", index };
  if (piece?.team && piece.team === board.camps[board.turn]) return { select: index };
  return selected >= 0 ? { action: "move", from: selected, to: index } : null;
}

function apply(kind, board, input) {
  if (kind === "gomoku") {
    const state = placeGomoku(board, input.index);
    return { state, invalid: state === board };
  }
  const result = input.action === "flip" ? flipJunqi(board, input.index) :
    moveJunqi(board, input.from, input.to);
  return { state: result.state, invalid: Boolean(result.error) };
}

function summary(kind, board) {
  if (!board) return "还没有棋局";
  if (kind === "gomoku") {
    if (board.winner) return board.winner === 1 ? "黑棋获胜" : "白棋获胜";
    return board.drawn ? "平局" : board.turn === 1 ? "黑方落子" : "白方落子";
  }
  if (board.reason === "draw") return "平局";
  if (board.reason) return "玩家 " + (board.winner + 1) + " 获胜";
  return "轮到玩家 " + (board.turn + 1);
}
module.exports = { start, boardView, action, apply, summary };
