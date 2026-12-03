import { bodyJson, json, reject } from "./http.js";
import { requirePermissions } from "./grants.js";
import { sharedRecord, expectRevision, saveShared } from "./shared-room.js";
import { currentPair, samePair } from "./shared-room.js";
import { createGomoku, placeGomoku } from "../demo/gomoku.js";
import { newJunqi, flipJunqi, moveJunqi } from "../demo/junqi.js";

function secureRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
}

function finished(game, kind) {
  return game.resigned !== null || (kind === "gomoku" ?
    Boolean(game.board.winner || game.board.drawn) : Boolean(game.board.reason));
}

function turn(game, kind) { return game.board.turn - (kind === "gomoku" ? 1 : 0); }

function publicBoard(board, kind) {
  if (kind === "gomoku") return { cells: board.cells, line: board.line, turn: board.turn,
    winner: board.winner, drawn: board.drawn, moves: board.moves.length };
  return { board: board.board.map(piece => !piece ? null : piece.faceUp ?
    { kind: piece.kind, team: piece.team, faceUp: true } : { faceUp: false }),
    camps: board.camps, turn: board.turn, winner: board.winner, reason: board.reason,
    moves: board.moves, quietMoves: board.quietMoves };
}

function gameView(record, pair, kind) {
  const game = samePair(record.value, pair) ? record.value : null;
  return { revision: record.revision, ready: pair.ready, seat: pair.seat,
    game: game ? { board: publicBoard(game.board, kind), resigned: game.resigned,
      finished: finished(game, kind), id: game.id } : null };
}

function act(game, pair, kind, input) {
  if (input.action === "start") {
    if (game && !finished(game, kind)) reject(409, "请先完成或认输当前棋局。");
    return { pair: pair.ids, id: crypto.randomUUID(), resigned: null,
      board: kind === "gomoku" ? createGomoku() : newJunqi(secureRandom) };
  }
  if (!game || finished(game, kind)) reject(409, "棋局已结束或尚未开始。");
  if (input.action === "resign") return { ...game, resigned: pair.seat };
  if (turn(game, kind) !== pair.seat) reject(409, "还没有轮到你。");
  if (kind === "gomoku" && input.action === "place") {
    const board = placeGomoku(game.board, input.index);
    if (board === game.board) reject(400, "这里不能落子。");
    return { ...game, board };
  }
  if (kind === "junqi" && ["flip", "move"].includes(input.action)) {
    const next = input.action === "flip" ? flipJunqi(game.board, input.index) :
      moveJunqi(game.board, input.from, input.to);
    if (next.error) reject(400, "这一步不符合规则。");
    return { ...game, board: next.state };
  }
  reject(400, "无效的棋局操作。");
}

export async function routeOnline(request, env, access, kind) {
  const pair = await currentPair(env, access);
  const key = "room.game." + kind;
  const record = await sharedRecord(env, access, key);
  if (request.method === "GET") return json({ match: gameView(record, pair, kind) });
  if (request.method !== "PUT") reject(405, "不支持此操作。");
  requirePermissions(access, ["notesEdit"]);
  if (!pair.ready) reject(409, "对方尚未绑定或已停用账号。");
  const input = await bodyJson(request, 4096);
  expectRevision(input, record);
  const game = samePair(record.value, pair) ? record.value : null;
  const value = act(game, pair, kind, input);
  const saved = await saveShared(request, env, access,
    { key, value, expected: record.revision }, pair);
  return json({ match: gameView(saved, pair, kind) });
}
