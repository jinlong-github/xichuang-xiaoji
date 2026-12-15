import { mountGomoku } from "./gomoku-ui.js";

const mounted = new WeakMap();
const compactPicker = window.matchMedia("(max-width: 35rem)");
const choices = [
  { id: "gomoku", title: "五子棋", en: "Gomoku",
    detail: "落下一子，默契一局", description: "A little strategy, a little togetherness" },
  { id: "junqi", title: "军棋翻棋", en: "Junqi",
    detail: "翻开未知，步步为营", description: "Reveal your pieces and find their flag" },
  { id: "photo", title: "回忆猜图", en: "Photo memories",
    detail: "这张照片，你还记得吗", description: "Do you remember where we were?" },
  { id: "pairs", title: "心有灵犀", en: "Perfect pairs",
    detail: "轮流翻牌，找出六对", description: "Take turns finding pairs" },
  { id: "lights", title: "小窗点灯", en: "Window lights",
    detail: "让九扇小窗一起亮起", description: "Light every window" },
  { id: "slide", title: "数字归家", en: "Slide home",
    detail: "移动方块，排好一到八", description: "Slide the tiles into order" }
];

const drawings = {
  pairs: '<path d="M14 24 4 14C-2 6 9 0 14 8 19 0 30 6 24 14Z"/><path d="M10 14h8"/>',
  lights: '<path d="M4 24V12a10 10 0 0 1 20 0v12ZM14 2v22M4 13h20"/>',
  slide: '<path d="M4 4h8v8H4zM16 4h8v8h-8zM4 16h8v8H4zM16 20h8l-3-3m3 3-3 3"/>',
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

async function loadPanel(target, id, context) {
  const { panel } = target;
  target.started = true;
  if (id === "gomoku") return mountGomoku(panel);
  panel.setAttribute("aria-busy", "true");
  panel.replaceChildren(label("p", "正在准备棋盘…", "Getting ready…"));
  try {
    const feature = id === "junqi" || id === "photo" ? id : "arcade";
    const code = feature === "junqi" ? import("./junqi-ui.js") :
      feature === "photo" ? import("./activities.js") : import("./arcade.js");
    const [module] = await Promise.all([code, context.featureStyle(feature)]);
    panel.replaceChildren();
    if (feature === "junqi") module.mountJunqi(panel);
    if (feature === "photo") module.renderGame(panel, context);
    if (feature === "arcade") module.mountArcade(panel, id);
  } catch {
    target.started = false;
    const retry = label("button", "加载失败，点击重试", "Load failed. Retry", "button");
    retry.type = "button";
    retry.onclick = () => loadPanel(target, id, context);
    panel.replaceChildren(retry);
  } finally {
    panel.removeAttribute("aria-busy");
  }
}

function select(view, id, focus = false) {
  const target = view.panels.get(id);
  if (!target.started) loadPanel(target, id, view.context);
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
  button.addEventListener("click", event => {
    select(view, game.id);
    if (event.detail > 0 && compactPicker.matches) {
      view.content.scrollIntoView({ block: "start", behavior: "instant" });
    }
  });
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
  view.content = content;
  const back = label("button", "换个游戏", "Choose another game", "text-button game-pick-return");
  back.type = "button";
  back.addEventListener("click", () => {
    switcher.scrollIntoView({ block: "start", behavior: "instant" });
    switcher.querySelector('[aria-selected="true"]').focus({ preventScroll: true });
  });
  content.append(back);
  choices.forEach((game, index) => {
    const button = gameChoice(view, game, index);
    const panel = document.createElement("section");
    panel.id = "game-panel-" + game.id;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", button.id);
    panel.hidden = true;
    view.panels.set(game.id, { button, panel, started: false });
    switcher.append(button);
    content.append(panel);
  });
  container.replaceChildren(switcher, content);
  mounted.set(container, view);
  select(view, "gomoku");
}
