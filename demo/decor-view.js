import { decorCatalog } from "./decor-catalog.js";
import { decorThumbnail } from "./decor-art.js";
import { paintWorldDecor } from "./love-world.js";

export function decorText(node, cn, en) {
  node.dataset.englishText = en;
  node.textContent = cn;
}

function requirements(item) {
  const cn = [], en = [];
  if (item.memories) {
    cn.push(item.memories + " 篇回忆");
    en.push(item.memories + " memories");
  }
  if (item.wishes) {
    cn.push(item.wishes + " 个完成的愿望");
    en.push(item.wishes + " fulfilled wishes");
  }
  return cn.length ? [cn.join(" · "), en.join(" · ")] : ["初始礼物", "Starter gift"];
}

function piece(item, toggle) {
  const card = document.createElement("article");
  card.className = "decor-piece";
  card.innerHTML = '<div class="decor-icon">' + decorThumbnail(item.id) + '</div>' +
    '<div class="decor-copy"><h3></h3><p></p><span class="decor-label"></span></div>' +
    '<button type="button" class="text-button" aria-pressed="false" disabled></button>';
  decorText(card.querySelector("h3"), item.name, item.en);
  decorText(card.querySelector("p"), ...requirements(item));
  const button = card.querySelector("button");
  button.dataset.decorChoice = item.id;
  button.addEventListener("click", () => toggle(item.id));
  return { item, card, button, label: card.querySelector(".decor-label") };
}

export function makeDecorView(root, toggle) {
  const pieces = decorCatalog.map(item => piece(item, toggle));
  root.querySelector("[data-decor-list]").replaceChildren(...pieces.map(entry => entry.card));
  return { pieces, preview: root.querySelector(".love-world"),
    refresh: root.querySelector("[data-decor-refresh]"),
    status: root.querySelector("[data-decor-status]"),
    memories: root.querySelector("[data-decor-memories]"),
    wishes: root.querySelector("[data-decor-wishes]"),
    unlocked: root.querySelector("[data-decor-unlocked]") };
}

function drawPiece(entry, data, editable) {
  const { item, card, button, label } = entry;
  const available = data?.available.includes(item.id);
  const earned = data?.earned.includes(item.id);
  const equipped = data?.equipped.includes(item.id);
  card.dataset.locked = String(!available);
  card.dataset.equipped = String(Boolean(equipped));
  if (!data) decorText(label, "等待同步", "Not synced");
  else if (equipped) decorText(label, "已布置", "Displayed");
  else if (earned) decorText(label, "已收藏", "Collected");
  else if (available) decorText(label, "可以解锁", "Ready to collect");
  else decorText(label, "尚未解锁", "Locked");
  button.disabled = !available || !editable;
  button.setAttribute("aria-pressed", String(Boolean(equipped)));
  button.dataset.englishLabel = item.en + (equipped ? ", remove" : ", display");
  button.setAttribute("aria-label", item.name + (equipped ? "，收起" : "，布置"));
  decorText(button, equipped ? "收起" : available ? "布置" : "未解锁",
    equipped ? "Remove" : available ? "Display" : "Locked");
}

export function drawDecor(view, home, data, busy, editable) {
  view.memories.textContent = String(data?.progress.memories ?? "—");
  view.wishes.textContent = String(data?.progress.wishes ?? "—");
  view.unlocked.textContent = data ? data.earned.length + " / " + decorCatalog.length : "—";
  view.refresh.disabled = busy;
  view.pieces.forEach(entry => drawPiece(entry, data, editable && !busy));
  paintWorldDecor(view.preview, data?.equipped);
  paintWorldDecor(home, data?.equipped);
}
