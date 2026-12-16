import { deal, playArcade, dailyBest, dailyResult } from "./arcade-model.js";
import { beijingDay } from "./story-time.js";

const rules = {
  pairs: ["每人翻两张，配对成功再翻。不同则换人，点下张牌时盖回。收集更多对的人赢。",
    "Flip two. Match to go again, miss to pass. The next flip hides misses. Most pairs wins."],
  lights: ["点一扇窗会同时切换它和上下左右的邻窗。把九扇窗都变成太阳。",
    "Tap to toggle a window and its direct neighbors. Turn all nine into suns."],
  slide: ["点空格旁边的数字，把它移进空格。按行排好 1 到 8，右下角留空。",
    "Slide a neighboring tile into the gap. Arrange 1 to 8 in rows, leaving the last spot open."]
};
const faces = [
  ["♡", "爱心", "Heart"], ["☀", "太阳", "Sun"], ["☾", "月亮", "Moon"],
  ["☆", "星星", "Star"], ["♪", "音符", "Note"], ["❀", "花朵", "Flower"]
];

function write(node, zh, en) {
  node.dataset.englishText = en;
  node.textContent = zh;
}

function element(tag, style, copy) {
  const node = document.createElement(tag);
  if (style) node.className = style;
  if (copy) write(node, ...copy);
  return node;
}

function control(zh, en, action) {
  const button = element("button", "button secondary", [zh, en]);
  button.type = "button";
  button.onclick = action;
  return button;
}

function face(state, i) {
  const value = state.cells[i];
  if (state.id === "lights") return value
    ? ["sun", "☀", "亮", "Lit"] : ["night", "☾", "暗", "Dark"];
  if (state.id === "slide") return value
    ? ["tile", value, value, value] : ["gap", "", "空位", "Empty"];
  const [icon, name, en] = faces[value];
  if (state.found.includes(i)) return ["found", icon, name + "，已配对", en + ", matched"];
  if (state.open.includes(i)) return ["open", icon, name, en];
  return ["back", "?", "未翻开", "Face down"];
}

function paintCell(view, button, i) {
  const [kind, text, name, en] = face(view.state, i);
  button.toggleAttribute("data-hint", i === view.hint);
  if (button.dataset.face === kind && button.textContent === String(text)) return;
  button.dataset.face = kind;
  button.textContent = text;
  button.dataset.englishLabel = (i + 1) + ": " + en;
  button.setAttribute("aria-label", (i + 1) + "：" + name);
}

function status(state, hint) {
  const { won, steps } = state;
  const count = steps + (steps === 1 ? " move" : " moves");
  if (state.id === "pairs") {
    const score = state.scores.join(" : ");
    const winner = state.scores[0] > state.scores[1] ? 1 : 2;
    const draw = state.scores[0] === state.scores[1];
    const zh = won ? (draw ? "平局" : winner + " 号胜出") : (state.turn + 1) + " 号翻牌";
    const en = won ? (draw ? "Draw" : "Player " + winner + " wins") : "Player " + (state.turn + 1);
    return [zh + " · " + score + " · " + steps + " 轮", en + " · " + score + " · " + count];
  }
  if (hint != null) return ["试试第 " + (hint + 1) + " 扇窗", "Try window " + (hint + 1)];
  const progress = state.id === "lights" ? state.cells.filter(Boolean).length + "/9 · " : "";
  return [(won ? "过关啦！" : progress) + steps + " 步", (won ? "Solved! " : progress) + count];
}

function refresh(view) {
  const { state, day, best } = view;
  view.cells.forEach((cell, i) => paintCell(view, cell, i));
  write(view.status, ...status(state, view.hint));
  view.help.disabled = state.won;
  const result = dailyResult(state, day, view.usedHint);
  view.share.root.hidden = !result;
  if (!result) resetShare(view.share);
  if (!day) return write(view.record, "练习不计入纪录", "Practice is unranked");
  if (view.replay) return write(view.record, day + " · 不计入纪录", day + " · Unranked");
  const unit = state.id === "pairs" ? " 轮" : " 步";
  const zh = best ? "本机最佳 " + best + unit : state.won ? "未保存纪录" : "本机暂无纪录";
  const en = best ? "Device best: " + best : state.won ? "Not saved" : "No device record yet";
  write(view.record, day + " · " + zh, day + " · " + en);
}

function start(view, day, seed, replay = false) {
  view.day = day;
  view.replay = replay;
  view.seed = seed;
  view.hint = null;
  view.usedHint = false;
  view.state = deal(view.id, seed);
  view.best = day && !replay ? dailyBest(view.id, day) : null;
  if (replay) write(view.title, "昨日挑战补玩", "Yesterday’s challenge");
  else write(view.title, ...(day ? ["每日挑战", "Daily challenge"] : ["自由练习", "Practice"]));
  refresh(view);
}

function trackFocus(view, i) {
  if (view.cursor === i) return;
  view.cells[view.cursor].tabIndex = -1;
  view.cursor = i;
  view.cells[i].tabIndex = 0;
}

function focus(view, i) {
  const cell = view.cells[i];
  cell.focus({ preventScroll: true });
  const { top, bottom } = cell.getBoundingClientRect();
  if (top < 4 || bottom > window.innerHeight - 4) {
    cell.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  }
}

function press(view, i) {
  const next = playArcade(view.state, i);
  if (next === view.state) return;
  view.state = next;
  view.hint = null;
  if (next.won && view.day && !view.replay) view.best = dailyBest(view.id, view.day, next.steps);
  focus(view, i);
  refresh(view);
}

function navigate(event, view, i) {
  const width = view.id === "pairs" ? 4 : 3;
  const col = i % width;
  const moves = { ArrowLeft: col ? -1 : 0, ArrowRight: col < width - 1 ? 1 : 0,
    ArrowDown: width, ArrowUp: -width, Home: -col, End: width - 1 - col };
  if (!Object.hasOwn(moves, event.key)) return;
  event.preventDefault();
  const next = i + moves[event.key];
  if (view.cells[next]) focus(view, next);
}

function makeBoard(view, titleId, helpId) {
  const board = element("div", "arcade-board");
  board.dataset.kind = view.id;
  board.setAttribute("role", "group");
  board.setAttribute("aria-labelledby", titleId);
  board.setAttribute("aria-describedby", helpId);
  view.cells = Array.from({ length: view.id === "pairs" ? 12 : 9 }, (_, i) => {
    const button = element("button", "arcade-cell");
    button.type = "button";
    button.tabIndex = i === 0 ? 0 : -1;
    button.onfocus = () => trackFocus(view, i);
    button.onclick = () => press(view, i);
    button.onkeydown = event => navigate(event, view, i);
    return button;
  });
  board.append(...view.cells);
  return board;
}

function makeActions(view) {
  const actions = element("div", "arcade-actions");
  const daily = () => {
    const day = beijingDay();
    start(view, day, day);
  };
  const practice = () => start(view, null, Math.random());
  const reset = () => start(view, view.day, view.seed, view.replay);
  view.help = control("提示", "Hint", () => {
    view.usedHint = true;
    view.hint = view.state.solution[0];
    focus(view, view.hint);
    refresh(view);
  });
  if (view.id === "lights") actions.append(view.help);
  actions.append(control("重来", "Restart", reset), control("换一局", "Shuffle", practice),
    control("今日题", "Today", daily));
  if (view.id !== "pairs") actions.append(control("补玩昨天", "Replay yesterday", () => {
    const day = beijingDay(Date.now() - 86_400_000);
    start(view, day, day, true);
  }));
  return actions;
}

function resetShare(share) {
  share.text.hidden = true;
  share.text.value = "";
  share.status.textContent = "";
}

async function copyResult(view) {
  const round = view.state;
  const copy = dailyResult(round, view.day, view.usedHint);
  if (!copy) return;
  const value = copy[document.documentElement.lang === "en" ? 1 : 0];
  const { text, status } = view.share;
  try {
    await navigator.clipboard.writeText(value);
    if (view.state !== round) return;
    resetShare(view.share);
    write(status, "已复制成绩", "Result copied");
  } catch {
    if (view.state !== round) return;
    text.value = value;
    text.hidden = false;
    write(status, "无法自动复制，请手动复制框内文字。", "Copy the text below manually.");
    text.focus();
    text.select();
  }
}

function makeShare(view) {
  const root = element("div", "arcade-share");
  const text = element("textarea");
  text.readOnly = true;
  text.rows = 2;
  text.setAttribute("aria-label", "可手动复制的成绩");
  text.dataset.englishLabel = "Result text to copy manually";
  const status = element("p");
  status.setAttribute("role", "status");
  root.append(control("复制成绩", "Copy result", () => copyResult(view)), status, text);
  return { root, text, status };
}

export function mountArcade(root, id) {
  const play = element("div", "arcade-play");
  const info = element("div", "panel arcade-info");
  const layout = element("div", "arcade");
  const view = { id, cursor: 0, title: element("h3"), status: element("p", "arcade-status"),
    record: element("p", "arcade-best") };
  view.status.setAttribute("role", "status");
  view.share = makeShare(view);
  const keys = element("p", "arcade-keys", ["方向键选格，回车或空格操作。",
    "Arrow keys to move. Enter or Space to play."]);
  keys.id = root.id + "-keys";
  play.append(view.status, makeBoard(view, root.getAttribute("aria-labelledby"), keys.id), keys);
  info.append(view.title, element("p", "", rules[id]), view.record, view.share.root,
    makeActions(view),
    element("small", "", ["按北京时间出题，换一局进入练习。纪录仅在本浏览器共享。",
      "Beijing time. Shuffle for practice. Records are shared only within this browser."]));
  layout.append(play, info);
  root.append(layout);
  const day = beijingDay();
  start(view, day, day);
}
