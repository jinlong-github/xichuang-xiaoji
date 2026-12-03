import { mountGomoku } from "./gomoku-ui.js";
import { mountJunqi } from "./junqi-ui.js";
import { renderGame } from "./activities.js";

const mounted = new WeakMap();
const choices = [
  { id: "gomoku", title: "五子棋", en: "Gomoku",
    detail: "落下一子，默契一局", description: "A little strategy, a little togetherness" },
  { id: "junqi", title: "军棋翻棋", en: "Junqi",
    detail: "翻开未知，步步为营", description: "Reveal your pieces and find their flag" },
  { id: "photo", title: "回忆猜图", en: "Photo memories",
    detail: "这张照片，你还记得吗", description: "Do you remember where we were?" }
];

const drawings = {
  gomoku: '<path d="M5 9h18M5 19h18M9 5v18M19 5v18" opacity=".45"/>' +
    '<circle cx="9" cy="9" r="4" fill="currentColor"/>' +
    '<circle cx="19" cy="19" r="4" fill="var(--surface)"/>',
  junqi: '<rect x="5" y="4" width="12" height="16" rx="3" transform="rotate(-9 5 4)"/>' +
    '<rect x="12" y="9" width="11" height="15" rx="3" fill="var(--surface)"/>' +
    '<path d="m17.5 13 3 3.5-3 3.5-3-3.5Z"/>',
  photo: '<rect x="4" y="3" width="20" height="23" rx="3"/>' +
    '<path d="M7 6h14v13H7zM7 17l4-5 4 4 3-3 3 4"/>' +
    '<circle cx="17.5" cy="9.5" r="1" fill="currentColor"/>'
};

function gameIcon(kind) {
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 28 28");
  icon.setAttribute("class", "game-choice-icon game-icon-" + kind);
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  icon.innerHTML = drawings[kind];
  return icon;
}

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
  const icon = gameIcon(game.id);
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
