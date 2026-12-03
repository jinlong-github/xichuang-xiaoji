import { createGomoku, placeGomoku } from "./gomoku.js";
import { newJunqi, flipJunqi, moveJunqi } from "./junqi.js";
import { fail, expectPreview, touch } from "./preview-records.js";

function finished(game, kind) {
  return game.resigned !== null || (kind === "gomoku" ?
    Boolean(game.board.winner || game.board.drawn) : Boolean(game.board.reason));
}

function publicBoard(board, kind) {
  if (kind === "gomoku") return { cells: board.cells, line: board.line, turn: board.turn,
    winner: board.winner, drawn: board.drawn, moves: board.moves.length };
  return { board: board.board.map(piece => !piece ? null : piece.faceUp ?
    { kind: piece.kind, team: piece.team, faceUp: true } : { faceUp: false }),
    camps: board.camps, turn: board.turn, winner: board.winner, reason: board.reason,
    moves: board.moves, quietMoves: board.quietMoves };
}

function gameView(game, kind, seat) {
  return { ready: true, seat, revision: game?.revision ?? null,
    game: game ? { board: publicBoard(game.board, kind), resigned: game.resigned,
      finished: finished(game, kind), id: game.id } : null };
}

function gameAction(game, kind, seat, input) {
  if (input.action === "start") {
    if (game && !finished(game, kind)) fail(409, "请先结束当前棋局。");
    return { id: crypto.randomUUID(), resigned: null,
      board: kind === "gomoku" ? createGomoku() : newJunqi() };
  }
  if (!game || finished(game, kind)) fail(409, "棋局已结束或尚未开始。");
  if (input.action === "resign") return { ...game, resigned: seat };
  if (game.board.turn - (kind === "gomoku" ? 1 : 0) !== seat) fail(409, "还没有轮到你。");
  if (kind === "gomoku" && input.action === "place") {
    const board = placeGomoku(game.board, input.index);
    if (board === game.board) fail(400, "这里不能落子。");
    return { ...game, board };
  }
  if (kind === "junqi" && ["flip", "move"].includes(input.action)) {
    const next = input.action === "flip" ? flipJunqi(game.board, input.index) :
      moveJunqi(game.board, input.from, input.to);
    if (next.error) fail(400, "这一步不符合规则。");
    return { ...game, board: next.state };
  }
  fail(400, "无效棋局操作。");
}

export function previewGame(data, kind, method, body, slot, now) {
  const seat = slot === "longlong" ? 0 : 1;
  const old = data.games[kind];
  if (method === "PUT") {
    expectPreview(body.revision, old);
    data.games[kind] = touch(gameAction(old, kind, seat, body), now);
  } else if (method !== "GET") fail(405, "开发预览不支持此操作。");
  return { match: gameView(data.games[kind], kind, seat) };
}
