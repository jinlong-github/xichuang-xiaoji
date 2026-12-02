import { mountGomoku } from "./gomoku-ui.js";
import { mountJunqi } from "./junqi-ui.js";
import { renderGame } from "./activities.js";

const mounted = new WeakMap();
const choices = [
  { id: "gomoku", title: "五子棋", en: "Gomoku", icon: "● ○",
    detail: "落下一子，默契一局", description: "A little strategy, a little togetherness" },
  { id: "junqi", title: "军棋翻棋", en: "Junqi", icon: "⚑",
    detail: "翻开未知，步步为营", description: "Reveal your pieces and find their flag" },
  { id: "photo", title: "回忆猜图", en: "Photo memories", icon: "▧",
    detail: "这张照片，你还记得吗", description: "Do you remember where we were?" }
];

function label(tag, chinese, english, style) {
  const item = document.createElement(tag);
  item.textContent = chinese;
  item.dataset.englishText = english;
  if (style) item.className = style;
  return item;
}

function select(view, id, focus = false) {
  const target = view.panels.get(id);
  if (!target.mounted) {
    if (id === "gomoku") mountGomoku(target.panel);
    if (id === "junqi") mountJunqi(target.panel);
    if (id === "photo") renderGame(target.panel, view.context);
    target.mounted = true;
  }
  for (const [key, entry] of view.panels) {
    entry.panel.hidden = key !== id;
    entry.button.setAttribute("aria-selected", String(key === id));
    entry.button.tabIndex = key === id ? 0 : -1;
  }
  if (focus) target.button.focus();
}

function navigate(event, view, index) {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  let next = (index + (event.key === "ArrowLeft" ? -1 : 1) + choices.length) % choices.length;
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = choices.length - 1;
  select(view, choices[next].id, true);
}

function gameChoice(view, game, index) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "game-choice";
  button.id = "game-tab-" + game.id;
  button.setAttribute("role", "tab");
  button.setAttribute("aria-controls", "game-panel-" + game.id);
  const icon = label("span", game.icon, game.icon, "game-choice-icon game-icon-" + game.id);
  icon.setAttribute("aria-hidden", "true");
  const copy = document.createElement("span");
  copy.className = "game-choice-copy";
  copy.append(label("strong", game.title, game.en));
  copy.append(label("span", game.detail, game.description));
  button.append(icon, copy);
  button.addEventListener("click", () => select(view, game.id));
  button.addEventListener("keydown", event => navigate(event, view, index));
  return button;
}

export function mountGames(container, context) {
  if (mounted.has(container)) return;
  const view = { context, panels: new Map() };
  const switcher = document.createElement("div");
  switcher.className = "game-switcher";
  switcher.setAttribute("role", "tablist");
  switcher.setAttribute("aria-label", "选择小游戏");
  switcher.dataset.englishLabel = "Choose a game";
  const content = document.createElement("div");
  content.className = "game-content";
  choices.forEach((game, index) => {
    const button = gameChoice(view, game, index);
    const panel = document.createElement("section");
    panel.id = "game-panel-" + game.id;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", button.id);
    panel.hidden = true;
    view.panels.set(game.id, { button, panel, mounted: false });
    switcher.append(button);
    content.append(panel);
  });
  container.replaceChildren(switcher, content);
  mounted.set(container, view);
  select(view, "gomoku");
}
