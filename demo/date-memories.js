import { dateOccurrence } from "./date-model.js";
import { encounterAt } from "./participants.js";
import { validDay } from "./life-model.js";
import { lifeNode, lifeLabel } from "./life-ui.js";
import { sharedText } from "./shared-channel.js";
import { memoryPage, replacePage } from "./pagination.js";

export function memoriesForDate(entries, item, today) {
  return entries.filter(note => !note.voices && validDay(note.date) && note.date <= today &&
    (item.id !== "encounter" || note.date >= encounterAt.slice(0, 10)) &&
    note.date === dateOccurrence(item, Number(note.date.slice(0, 4))));
}

function memoryRow(note, open) {
  const row = lifeNode("button", "date-memory-row");
  row.type = "button";
  const date = lifeNode("time", "", note.date, true);
  date.dateTime = note.date;
  const text = lifeNode("span", "", note.title, true);
  row.append(date, text);
  row.onclick = () => open(note);
  return row;
}

function drawReview(host, state, open, selectPage) {
  const heading = host.querySelector("[data-review-title]");
  const list = host.querySelector("[data-review-list]");
  const status = host.querySelector("[data-review-count]");
  const { selected, entries, today } = state;
  host.hidden = !selected;
  if (!selected) {
    list.replaceChildren();
    heading.textContent = "";
    status.textContent = "";
    return;
  }
  sharedText(heading, selected.name + " · 回忆回顾",
    (selected.englishName || selected.name) + " · Memories");
  const view = memoryPage(memoriesForDate(entries, selected, today), state.page, 12);
  state.page = view.page;
  sharedText(status, "真实记录 " + view.total + " 篇", view.total + " saved memories");
  const rows = lifeNode("div", "date-memory-list");
  rows.append(...view.items.map(note => memoryRow(note, open)));
  if (!view.total) rows.append(lifeLabel("p", "life-hint",
    "还没有这一天的真实小记。", "No saved memories for this date yet."));
  replacePage(list, rows, view, selectPage);
}

export function mountDateMemories(host, open) {
  const state = { selected: null, entries: [], today: "", page: 0, language: "" };
  const draw = () => drawReview(host, state, open, next => { state.page = next; draw(); });
  host.querySelector("[data-review-close]").onclick = () => { state.selected = null; draw(); };
  return {
    select(item, day) {
      state.selected = item;
      state.today = day;
      state.page = 0;
      draw();
      host.scrollIntoView({ block: "nearest" });
    },
    entries(notes) { state.entries = notes; if (state.selected) draw(); },
    update(items, day, allowed) {
      if (!state.selected) return;
      const next = allowed ? items.find(item => item.id === state.selected.id) : null;
      const language = document.documentElement.lang;
      const changed = JSON.stringify(next) !== JSON.stringify(state.selected) ||
        state.today !== day || state.language !== language;
      state.selected = next;
      state.today = day;
      state.language = language;
      if (changed) draw();
    }
  };
}
