import { dashboardMarkup } from "./dashboard-markup.js";
import { memoryImage, openMemory, memoryExcerpt } from "./memory-ui.js";
import { original, english } from "./language.js";
import { stageOf } from "./journey-data.js";
import { mountSharedChannel } from "./shared-channel.js";

const dashboardUrls = [];

function node(tag, value, style) {
  const el = document.createElement(tag);
  if (value) el.textContent = value;
  if (style) el.className = style;
  return el;
}

function photoTile(note) {
  const button = node("button", "", "dashboard-photo memory-frame");
  button.type = "button";
  button.setAttribute("aria-label", note.title);
  button.append(memoryImage(note, dashboardUrls));
  const caption = node("span", note.place || note.title);
  button.append(note.voices ? caption : original(caption));
  if (note.voices) {
    const source = node("small", "示例", "dashboard-photo-source");
    source.dataset.englishText = "Sample";
    button.append(source);
  }
  button.addEventListener("click", () => openMemory(note));
  return button;
}

function eventTile(note) {
  const row = node("div", "", "dashboard-event");
  const marker = node("span", "♡", "dashboard-node");
  marker.setAttribute("aria-hidden", "true");
  const button = node("button", "", "dashboard-event-card");
  button.type = "button";
  const copy = node("div", "", "dashboard-event-copy");
  const day = note.date.slice(5).replace("-", ".");
  const stage = stageOf(note).label;
  const date = node("time", day + " · " + stage, "dashboard-event-date");
  date.dateTime = note.time ? note.date + "T" + note.time + ":00+08:00" : note.date;
  date.dataset.englishText = day + " · " + english(stage);
  const title = node("strong", note.title);
  const excerpt = node("span", memoryExcerpt(note), "dashboard-event-excerpt");
  copy.append(date, note.voices ? title : original(title),
    note.voices ? excerpt : original(excerpt));
  if (note.voices) {
    const source = node("span", "示例故事", "dashboard-event-source");
    source.dataset.englishText = "Sample story";
    copy.append(source);
  }
  const hasPhoto = Boolean(note.photo || note.assets?.length);
  button.dataset.media = hasPhoto ? "photo" : "text";
  button.dataset.noteId = note.id;
  if (hasPhoto) {
    const frame = node("span", "", "dashboard-event-photo memory-frame");
    const image = memoryImage(note, dashboardUrls);
    if (note.photo) image.sizes = "64px";
    frame.append(image);
    button.append(frame);
  }
  button.append(copy);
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
  const sample = photos.some(note => note.voices);
  hint.dataset.englishText = sample ? "Items marked Sample are fictional." :
    "Recently collected photos";
  hint.textContent = sample ? "标记为示例的故事与配图均为虚构" : "最近收藏的照片";
  const events = entries.slice(0, 3).reverse();
  root.querySelector("[data-dashboard-events]").replaceChildren(...events.map(eventTile));
}

export function mountDashboard() {
  const root = document.querySelector("#home-dashboard");
  if (!root || root.dataset.mounted) return;
  root.innerHTML = dashboardMarkup;
  root.dataset.mounted = "true";
  const pet = root.querySelector(".dashboard-pet");
  mountSharedChannel({ root: pet, path: "/api/room/pet", field: "pet", pollMs: 12000,
    render: data => {
      const level = pet.querySelector("[data-dashboard-pet-level]");
      const next = String(data?.level ?? "—");
      if (level.textContent !== next) level.textContent = next;
      const progress = pet.querySelector("progress");
      const max = [3, 10, 20, 20][(data?.level || 1) - 1];
      if (progress.max !== max) progress.max = max;
      const value = Math.min(data?.count || 0, max);
      if (progress.value !== value) progress.value = value;
    } });
}
