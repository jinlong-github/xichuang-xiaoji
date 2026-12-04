import { dashboardMarkup } from "./dashboard-markup.js";
import { memoryImage, openMemory, memoryExcerpt } from "./memory-ui.js";
import { original } from "./language.js";
import { stageOf } from "./journey-data.js";
import { mountSharedChannel, sharedText } from "./shared-channel.js";

const dashboardUrls = [];

function node(tag, value, style) {
  const el = document.createElement(tag);
  if (value) el.textContent = value;
  if (style) el.className = style;
  return el;
}

function photoTile(note) {
  const button = node("button", "", "dashboard-photo");
  button.type = "button";
  button.setAttribute("aria-label", note.title);
  button.append(memoryImage(note, dashboardUrls));
  const caption = node("span", note.place || note.title);
  button.append(note.voices ? caption : original(caption));
  button.addEventListener("click", () => openMemory(note));
  return button;
}

function eventTile(note, index) {
  const row = node("div", "", "dashboard-event");
  row.dataset.side = index % 2 ? "right" : "left";
  const marker = node("span", "♡", "dashboard-node");
  marker.setAttribute("aria-hidden", "true");
  const button = node("button", "", "dashboard-event-card");
  button.type = "button";
  const copy = node("div", "", "dashboard-event-copy");
  const date = node("span", note.date.slice(5).replace("-", ".") + " · " + stageOf(note).label,
    "dashboard-event-date");
  date.dataset.englishText = note.date.slice(5).replace("-", ".") + " · Memory";
  const title = node("strong", note.title);
  const excerpt = node("span", memoryExcerpt(note), "dashboard-event-excerpt");
  copy.append(date, note.voices ? title : original(title),
    note.voices ? excerpt : original(excerpt));
  button.append(memoryImage(note, dashboardUrls), copy);
  button.addEventListener("click", () => openMemory(note));
  row.append(marker, button);
  return row;
}

export function renderDashboardMemories(entries) {
  const root = document.querySelector("#home-dashboard");
  if (!root?.dataset.mounted) return;
  dashboardUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
  const photos = entries.filter(note => note.photo || note.assets?.length).slice(0, 4);
  root.querySelector("[data-dashboard-photos]").replaceChildren(...photos.map(photoTile));
  const hint = root.querySelector("[data-dashboard-hint]");
  const sample = photos.length && photos.every(note => note.voices);
  sharedText(hint, sample ? "示例故事与配图均为虚构" : "最近收藏的照片",
    sample ? "Fictional sample memories" : "Recently collected photos");
  const events = entries.slice(0, 3).reverse();
  root.querySelector("[data-dashboard-events]").replaceChildren(...events.map(eventTile));
}

export function mountDashboard() {
  const root = document.querySelector("#home-dashboard");
  if (!root || root.dataset.mounted) return;
  root.innerHTML = dashboardMarkup;
  root.dataset.mounted = "true";
  const pet = root.querySelector(".dashboard-pet");
  mountSharedChannel({ root: pet, path: "/api/room/pet", field: "pet", render: data => {
    pet.querySelector("[data-dashboard-pet-level]").textContent = data?.level ?? "—";
    const progress = pet.querySelector("progress");
    progress.max = [3, 10, 20, 20][(data?.level || 1) - 1];
    progress.value = Math.min(data?.count || 0, progress.max);
  } });
}
