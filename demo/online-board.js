import { junqiKinds, junqiTargets } from "./junqi.js";

export function matchTurn(match, kind) {
  return match?.game ? match.game.board.turn - (kind === "gomoku" ? 1 : 0) : -1;
}

export function matchCanPlay(match, kind, meta) {
  return !!(match?.ready && match.game && !match.game.finished && meta.editable && !meta.busy &&
    matchTurn(match, kind) === match.seat);
}

export function gameStatus(match, kind) {
  if (!match?.ready) return ["等待对方绑定账号", "Waiting for your partner to link their account"];
  if (!match.game) return ["开启一局异地棋局吧", "Start a game together"];
  const { board, resigned, finished } = match.game;
  if (finished) {
    if (resigned !== null) return resigned === match.seat ? ["你已认输", "You resigned"] :
      ["对方已认输，你获胜", "Partner resigned; you win"];
    const draw = kind === "gomoku" ? board.drawn : board.reason === "draw";
    if (draw) return ["本局和棋", "Draw"];
    const winner = board.winner - (kind === "gomoku" ? 1 : 0);
    return winner === match.seat ? ["你赢了这一局 ♡", "You won ♡"] :
      ["对方赢了这一局 ♡", "Your partner won ♡"];
  }
  return matchTurn(match, kind) === match.seat ? ["轮到你啦", "Your turn"] :
    ["等待对方行动", "Partner's turn"];
}

export function chooseJunqi(board, selected, index) {
  if (selected != null && junqiTargets(board, selected).includes(index)) {
    return { action: { action: "move", from: selected, to: index }, selected: null };
  }
  const piece = board.board[index];
  if (piece && !piece.faceUp) return { action: { action: "flip", index }, selected: null };
  return { selected: selected !== index && junqiTargets(board, index).length ? index : null };
}

function keyboard(event, cells, index, columns) {
  const row = Math.floor(index / columns);
  const next = { ArrowLeft: index % columns ? index - 1 : index,
    ArrowRight: index % columns < columns - 1 ? index + 1 : index,
    ArrowUp: row ? index - columns : index,
    ArrowDown: index + columns < cells.length ? index + columns : index }[event.key];
  if (next == null) return;
  event.preventDefault();
  cells.forEach((cell, i) => { cell.tabIndex = i === next ? 0 : -1; });
  cells[next].focus();
}

export function makeOnlineBoard(host, kind, choose) {
  const columns = kind === "gomoku" ? 15 : 5;
  const cells = Array.from({ length: kind === "gomoku" ? 225 : 50 }, (_, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "online-cell";
    button.tabIndex = index === 0 ? 0 : -1;
    button.addEventListener("click", () => choose(index));
    return button;
  });
  cells.forEach((cell, index) => cell.addEventListener("keydown", event =>
    keyboard(event, cells, index, columns)));
  host.replaceChildren(...cells);
  return cells;
}

function gomokuCell(cell, board, index, enabled) {
  const stone = board?.cells[index] || 0;
  cell.dataset.stone = String(stone);
  cell.dataset.win = String(Boolean(board?.line.includes(index)));
  cell.setAttribute("aria-disabled", String(!enabled || Boolean(stone)));
  const name = document.documentElement.lang === "en" ? ["empty", "black", "white"] :
    ["空位", "黑棋", "白棋"];
  cell.setAttribute("aria-label", (Math.floor(index / 15) + 1) + "," +
    (index % 15 + 1) + " · " + name[stone]);
}

function junqiCell(cell, board, index, selected, targets, enabled) {
  const piece = board?.board[index];
  const lang = document.documentElement.lang === "en";
  cell.dataset.team = piece?.faceUp ? piece.team : "";
  cell.dataset.hiddenPiece = String(Boolean(piece && !piece.faceUp));
  cell.dataset.selected = String(index === selected);
  cell.dataset.target = String(targets.includes(index));
  const definition = piece?.faceUp ? junqiKinds[piece.kind] : null;
  cell.textContent = definition ? (lang ? definition.short : definition.name) : piece ? "?" : "";
  cell.setAttribute("aria-label", (Math.floor(index / 5) + 1) + "," + (index % 5 + 1) +
    " · " + (definition ? (lang ? definition.english : definition.name) : piece ? "?" : "—"));
  cell.setAttribute("aria-disabled", String(!enabled));
}

export function drawOnlineBoard(cells, match, kind, selected, meta) {
  const board = match?.game?.board;
  const enabled = matchCanPlay(match, kind, meta);
  const targets = kind === "junqi" && board && selected != null && enabled ?
    junqiTargets(board, selected) : [];
  cells.forEach((cell, index) => {
    if (kind === "gomoku") gomokuCell(cell, board, index, enabled);
    else junqiCell(cell, board, index, selected, targets, enabled);
  });
}
