import { createGomoku, placeGomoku, undoGomoku, gomokuSize } from "./gomoku.js";

const mounted = new WeakMap();

function text(tag, chinese, english, style) {
  const item = document.createElement(tag);
  item.textContent = chinese;
  item.dataset.englishText = english;
  if (style) item.className = style;
  return item;
}

function setText(item, chinese, english) {
  item.dataset.englishText = english;
  item.textContent = document.documentElement.lang === "en" ? english : chinese;
}

function control(chinese, english, handler) {
  const button = text("button", chinese, english, "button secondary");
  button.type = "button";
  button.addEventListener("click", handler);
  return button;
}

function pointDescription(index, player) {
  const row = Math.floor(index / gomokuSize) + 1;
  const column = index % gomokuSize + 1;
  const chinese = ["空位", "黑子", "白子"][player];
  const english = ["empty", "black stone", "white stone"][player];
  return [`第 ${row} 行，第 ${column} 列，${chinese}`, `Row ${row}, column ${column}, ${english}`];
}

function focusPoint(view, index) {
  view.points[view.focus].tabIndex = -1;
  view.focus = index;
  view.points[index].tabIndex = 0;
  view.points[index].focus({ preventScroll: true });
}

function navigateBoard(event, view, index) {
  const row = Math.floor(index / gomokuSize);
  const column = index % gomokuSize;
  const offsets = { ArrowLeft: [row, column - 1], ArrowRight: [row, column + 1],
    ArrowUp: [row - 1, column], ArrowDown: [row + 1, column],
    Home: [row, 0], End: [row, gomokuSize - 1] };
  if (!Object.hasOwn(offsets, event.key)) return;
  event.preventDefault();
  const [nextRow, nextColumn] = offsets[event.key];
  const bound = value => Math.max(0, Math.min(gomokuSize - 1, value));
  focusPoint(view, bound(nextRow) * gomokuSize + bound(nextColumn));
}

function play(view, index) {
  const next = placeGomoku(view.state, index);
  if (next === view.state) return;
  view.state = next;
  closeReset(view);
  focusPoint(view, index);
  refresh(view);
}

function makePoint(view, index) {
  const point = document.createElement("button");
  point.type = "button";
  point.className = "gomoku-point";
  point.setAttribute("role", "gridcell");
  point.tabIndex = index === view.focus ? 0 : -1;
  const row = Math.floor(index / gomokuSize);
  const column = index % gomokuSize;
  point.dataset.star = String([3, 7, 11].includes(row) && [3, 7, 11].includes(column));
  const stone = document.createElement("span");
  stone.className = "gomoku-stone";
  stone.setAttribute("aria-hidden", "true");
  point.append(stone);
  point.addEventListener("click", () => play(view, index));
  point.addEventListener("keydown", event => navigateBoard(event, view, index));
  return point;
}

function board(view) {
  const frame = document.createElement("div");
  frame.className = "gomoku-board";
  frame.setAttribute("role", "grid");
  frame.setAttribute("aria-label", "十五路五子棋棋盘，方向键移动，回车落子");
  frame.dataset.englishLabel = "15 by 15 Gomoku board. Use arrow keys and Enter to play.";
  for (let row = 0; row < gomokuSize; row++) {
    const line = document.createElement("div");
    line.className = "gomoku-row";
    line.setAttribute("role", "row");
    for (let column = 0; column < gomokuSize; column++) {
      const point = makePoint(view, row * gomokuSize + column);
      view.points.push(point);
      line.append(point);
    }
    frame.append(line);
  }
  return frame;
}

function refreshPoints(view) {
  const state = view.state;
  const last = state.moves.at(-1)?.index;
  const winning = new Set(state.line);
  for (const [index, point] of view.points.entries()) {
    const player = state.cells[index];
    point.dataset.player = String(player);
    point.dataset.last = String(index === last);
    point.dataset.winning = String(winning.has(index));
    point.setAttribute("aria-disabled", String(Boolean(player || state.winner || state.drawn)));
    const [chinese, english] = pointDescription(index, player);
    point.dataset.englishLabel = english;
    point.setAttribute("aria-label", document.documentElement.lang === "en" ? english : chinese);
  }
}

function refresh(view) {
  const { winner, turn, moves, drawn } = view.state;
  const player = winner || turn;
  const chinese = player === 1 ? "黑方" : "白方";
  const english = player === 1 ? "Black" : "White";
  setText(view.status, drawn ? "棋盘已满，平局" : chinese + (winner ? "获胜！" : "落子"),
    drawn ? "Full board — a draw" : english + (winner ? " wins!" : " to play"));
  setText(view.count, `已落 ${moves.length} 手`, `${moves.length} moves played`);
  view.indicator.dataset.player = String(player);
  view.indicator.hidden = drawn;
  view.undo.disabled = moves.length === 0;
  view.frame.dataset.finished = String(Boolean(winner || drawn));
  refreshPoints(view);
}

function rules() {
  const card = document.createElement("aside");
  card.className = "gomoku-rules";
  card.append(text("h3", "先连成五子，就赢了", "Connect five to win"));
  const list = document.createElement("ul");
  const lines = [
    ["黑方先手，两人轮流在交叉点落子。", "Black starts. Take turns placing a stone."],
    ["横、竖或斜线连续五子及以上获胜。", "Five or more in any straight line wins."],
    ["自由规则，不设禁手；满盘未分胜负为平局。", "No forbidden moves. A full board is a draw."],
    ["可悔一步，也可以重新开始。", "Undo the last move or start a fresh game."]
  ];
  lines.forEach(([zh, en]) => list.append(text("li", zh, en)));
  card.append(list, text("p", "同一设备轮流操作 · 切换页面会保留本局",
    "Take turns on one device. Your game stays while browsing.", "gomoku-mode"));
  card.append(text("p", "键盘：方向键移动，Enter / 空格落子。",
    "Keyboard: arrow keys to move, Enter or Space to play.", "gomoku-keyboard"));
  return card;
}

function closeReset(view, restoreFocus = false) {
  view.confirm.hidden = true;
  view.reset.setAttribute("aria-expanded", "false");
  if (restoreFocus) view.reset.focus();
}

function resetGame(view) {
  view.state = createGomoku();
  closeReset(view, true);
  refresh(view);
}

function requestReset(view) {
  const { moves, winner, drawn } = view.state;
  if (!moves.length || winner || drawn) return resetGame(view);
  view.confirm.hidden = false;
  view.reset.setAttribute("aria-expanded", "true");
  view.cancel.focus();
}

function resetConfirmation(view) {
  const group = document.createElement("div");
  group.className = "gomoku-reset-confirm";
  group.id = "gomoku-reset-confirm";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "确认重新开始五子棋");
  group.dataset.englishLabel = "Confirm a new Gomoku game";
  group.hidden = true;
  group.append(text("p", "重新开始会清空当前棋盘。", "A new game clears the current board."));
  const actions = document.createElement("div");
  actions.className = "gomoku-reset-actions";
  const confirm = control("确定重开", "Start again", () => resetGame(view));
  confirm.className = "button";
  view.cancel = control("取消", "Cancel", () => closeReset(view, true));
  actions.append(confirm, view.cancel);
  group.append(actions);
  group.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    closeReset(view, true);
  });
  return group;
}

function gameSurface(view) {
  const surface = document.createElement("section");
  surface.className = "gomoku-play";
  const header = document.createElement("div");
  header.className = "gomoku-header";
  const current = document.createElement("div");
  current.className = "gomoku-current";
  view.indicator = document.createElement("span");
  view.indicator.className = "gomoku-indicator";
  view.indicator.setAttribute("aria-hidden", "true");
  view.status = document.createElement("h3");
  view.status.setAttribute("role", "status");
  view.status.setAttribute("aria-live", "polite");
  current.append(view.indicator, view.status);
  view.count = document.createElement("p");
  view.count.className = "gomoku-count";
  header.append(current, view.count);
  const actions = document.createElement("div");
  actions.className = "gomoku-actions";
  view.undo = control("悔一步", "Undo move", () => {
    view.state = undoGomoku(view.state);
    closeReset(view);
    refresh(view);
  });
  view.reset = control("重新开始", "New game", () => requestReset(view));
  view.reset.setAttribute("aria-expanded", "false");
  view.reset.setAttribute("aria-controls", "gomoku-reset-confirm");
  view.confirm = resetConfirmation(view);
  actions.append(view.undo, view.reset);
  surface.append(header, board(view), actions, view.confirm);
  return surface;
}

export function mountGomoku(container) {
  if (mounted.has(container)) return;
  const view = { state: createGomoku(), points: [], focus: 112 };
  view.frame = document.createElement("div");
  view.frame.className = "gomoku-layout";
  view.frame.append(gameSurface(view), rules());
  container.replaceChildren(view.frame);
  mounted.set(container, view);
  window.addEventListener("journal:language", () => refresh(view));
  refresh(view);
}
