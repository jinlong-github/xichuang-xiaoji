import { newJunqi, flipJunqi, moveJunqi, junqiTargets, junqiMovable, junqiKinds } from "./junqi.js";
import { junqiText, junqiLabel, junqiPlayer, junqiStatus } from "./junqi-copy.js";
import { junqiCellLabel, junqiHistory, junqiRules } from "./junqi-copy.js";

const games = new WeakMap();

function command(zh, en, run, style = "button secondary") {
  const button = junqiText("button", zh, en, style);
  button.type = "button";
  button.addEventListener("click", run);
  return button;
}

function cell(game, piece, index, targets) {
  const button = junqiText("button", undefined, undefined, "junqi-cell");
  button.type = "button";
  button.dataset.index = String(index);
  button.tabIndex = index === game.focus ? 0 : -1;
  button.dataset.selected = String(game.selected === index);
  button.dataset.target = String(targets.includes(index));
  button.dataset.last = String(game.state.last?.to === index);
  const label = junqiCellLabel(piece, index, game.selected === index, targets.includes(index));
  junqiLabel(button, ...label);
  if (piece?.faceUp) {
    const definition = junqiKinds[piece.kind];
    button.dataset.team = piece.team;
    button.append(junqiText("span", definition.name, definition.short, "junqi-piece-name"));
    const marks = { flag: "⚑", mine: "◆", bomb: "✦" };
    const symbol = definition.rank || marks[piece.kind];
    const rank = junqiText("span", String(symbol), String(symbol), "junqi-piece-rank");
    rank.setAttribute("aria-hidden", "true");
    button.append(rank);
  } else if (piece) {
    button.dataset.covered = "true";
    const mark = junqiText("span", "✦", "✦", "junqi-piece-back");
    mark.setAttribute("aria-hidden", "true");
    button.append(mark);
  } else button.dataset.empty = "true";
  return button;
}

function paintBoard(game, focus = false) {
  const targets = game.selected === null ? [] : junqiTargets(game.state, game.selected);
  const rows = Array.from({ length: 10 }, (_, row) => {
    const line = junqiText("div", undefined, undefined, "junqi-row");
    line.setAttribute("role", "row");
    for (let column = 0; column < 5; column++) {
      const index = row * 5 + column;
      const holder = junqiText("div", undefined, undefined, "junqi-space");
      holder.setAttribute("role", "gridcell");
      holder.append(cell(game, game.state.board[index], index, targets));
      line.append(holder);
    }
    return line;
  });
  game.board.replaceChildren(...rows);
  if (focus) game.board.querySelector('[data-index="' + game.focus + '"]').focus({
    preventScroll: true
  });
}

function writeText(node, pair) {
  node.dataset.englishText = pair[1];
  node.textContent = pair[0];
}

function update(game, focus = false) {
  const state = game.state;
  writeText(game.status, junqiStatus(state));
  writeText(game.report, game.message || junqiHistory(state.last));
  const hidden = state.board.filter(piece => piece && !piece.faceUp).length;
  writeText(game.count, ["第 " + (state.moves + 1) + " 回合 · 还有 " + hidden + " 枚暗棋",
    "Turn " + (state.moves + 1) + " · " + hidden + " hidden pieces"]);
  for (let player = 0; player < 2; player++) {
    const node = game.players[player];
    node.dataset.active = String(player === state.turn && !state.reason);
    node.dataset.team = state.camps[player] || "unassigned";
    writeText(node, junqiPlayer(state, player));
  }
  const events = [...state.history].reverse().slice(0, 5);
  game.history.replaceChildren(...events.map(event => junqiText("li", ...junqiHistory(event))));
  paintBoard(game, focus);
}

function act(game, index) {
  if (game.state.reason) return;
  const piece = game.state.board[index];
  game.focus = index;
  game.message = null;
  let result;
  if (piece && !piece.faceUp) result = flipJunqi(game.state, index);
  else if (piece?.team === game.state.camps[game.state.turn] && junqiMovable(piece)) {
    game.selected = game.selected === index ? null : index;
    return update(game, true);
  } else if (game.selected !== null) result = moveJunqi(game.state, game.selected, index);
  else game.message = ["请选择己方可移动棋子，或翻开一枚暗棋。",
    "Select one of your movable pieces, or flip a hidden piece."];
  if (result?.error) game.message = ["这里不能走。请选择高亮格，或重新选棋。",
    "That move is not allowed. Choose a highlighted square or another piece."];
  if (result && !result.error) {
    game.state = result.state;
    game.selected = null;
  }
  update(game, true);
}

function moveFocus(game, event) {
  const button = event.target.closest("[data-index]");
  if (!button) return;
  const current = Number(button.dataset.index);
  const row = Math.floor(current / 5);
  const column = current % 5;
  const positions = { ArrowUp: Math.max(0, row - 1) * 5 + column,
    ArrowDown: Math.min(9, row + 1) * 5 + column,
    ArrowLeft: row * 5 + Math.max(0, column - 1),
    ArrowRight: row * 5 + Math.min(4, column + 1), Home: row * 5, End: row * 5 + 4 };
  if (!(event.key in positions)) return;
  event.preventDefault();
  const target = positions[event.key];
  button.tabIndex = -1;
  game.focus = target;
  const next = game.board.querySelector('[data-index="' + target + '"]');
  next.tabIndex = 0;
  next.focus();
}

function reset(game) {
  game.state = newJunqi();
  game.selected = null;
  game.focus = 0;
  game.message = null;
  game.confirm.hidden = true;
  update(game, true);
}

function resetControls(game) {
  const controls = junqiText("div", undefined, undefined, "junqi-controls");
  controls.append(command("新开一局", "New game", () => {
    if (!game.state.moves || game.state.reason) reset(game);
    else {
      game.confirm.hidden = false;
      game.confirm.querySelector("button").focus();
    }
  }));
  game.confirm = junqiText("div", undefined, undefined, "junqi-confirm");
  game.confirm.hidden = true;
  game.confirm.append(junqiText("p", "重新洗牌？本局进度将清空。",
    "Shuffle again? This will clear the current game."));
  game.confirm.append(command("确认重新开局", "Start a new game", () => reset(game)));
  game.confirm.append(command("继续本局", "Keep playing", () => {
    game.confirm.hidden = true;
    controls.querySelector("button").focus();
  }));
  controls.append(game.confirm);
  return controls;
}

function matchHeader(game) {
  const header = junqiText("div", undefined, undefined, "junqi-match-header");
  game.status = junqiText("h3");
  game.status.setAttribute("role", "status");
  game.count = junqiText("p", "", "", "junqi-count");
  game.report = junqiText("p", "", "", "junqi-feedback");
  game.report.setAttribute("role", "status");
  const players = junqiText("div", undefined, undefined, "junqi-players");
  game.players = [junqiText("span"), junqiText("span")];
  players.append(...game.players);
  header.append(game.status, players, game.count, game.report);
  return header;
}

function sidePanel(game) {
  const aside = junqiText("aside", undefined, undefined, "junqi-sidebar");
  const history = junqiText("details", undefined, undefined, "junqi-history");
  history.append(junqiText("summary", "最近几步", "Recent moves"));
  game.history = junqiText("ol");
  history.append(game.history);
  aside.append(resetControls(game), junqiRules(), history);
  return aside;
}

export function mountJunqi(container) {
  if (games.has(container)) return;
  const game = { state: newJunqi(), selected: null, focus: 0, message: null };
  games.set(container, game);
  const shell = junqiText("section", undefined, undefined, "junqi-game");
  const introduction = junqiText("div", undefined, undefined, "junqi-introduction");
  introduction.append(junqiText("h2", "军棋翻棋", "Army flip chess"));
  introduction.append(junqiText("p", "翻开未知，走好眼前这一步。",
    "Turn over the unknown. Make your next move count."));
  introduction.append(junqiText("span", "休闲版 · 双人同屏", "Casual rules · Shared screen",
    "junqi-mode"));
  const layout = junqiText("div", undefined, undefined, "junqi-layout");
  game.board = junqiText("div", undefined, undefined, "junqi-board");
  game.board.setAttribute("role", "grid");
  junqiLabel(game.board, "军棋棋盘，10 行 5 列，使用方向键选格", "Army chess, 10 by 5, arrow keys to move");
  game.board.setAttribute("aria-rowcount", "10");
  game.board.setAttribute("aria-colcount", "5");
  game.board.addEventListener("click", event => {
    const button = event.target.closest("[data-index]");
    if (button) act(game, Number(button.dataset.index));
  });
  game.board.addEventListener("keydown", event => moveFocus(game, event));
  const play = junqiText("div", undefined, undefined, "junqi-play-area");
  play.append(matchHeader(game), game.board);
  layout.append(play, sidePanel(game));
  shell.append(introduction, layout);
  container.replaceChildren(shell);
  update(game);
}
