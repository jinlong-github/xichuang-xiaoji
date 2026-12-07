import { canCelebrateDate, dateOccurrence } from "./date-model.js";
import { encounterAt } from "./participants.js";
import { validDay } from "./life-model.js";
import { lifeNode, lifeLabel } from "./life-ui.js";
import { sharedText } from "./shared-channel.js";
import { memoryPage, replacePage } from "./pagination.js";
import { mountDateCelebration } from "./date-celebration.js";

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

function drawReview(host, state, selectPage) {
  const { heading, list, status, selected, today, mode, entries, celebration } = state;
  const celebrating = mode === "celebrate" && Boolean(selected);
  host.hidden = !selected;
  host.toggleAttribute("data-celebrating", celebrating);
  if (!selected) {
    celebration.clear();
    list.replaceChildren();
    heading.textContent = "";
    status.textContent = "";
    return;
  }
  const names = celebrating ? ["心动回忆卡", "Anniversary card"] : ["回忆回顾", "Memories"];
  sharedText(heading, selected.name + " · " + names[0],
    (selected.englishName || selected.name) + " · " + names[1]);
  if (state.content !== "ready") {
    if (celebrating) celebration.show([], state.content, today, false);
    else celebration.clear();
    list.replaceChildren();
    const pending = state.content === "loading";
    sharedText(status, pending ? "正在加载小记…" : "暂时未能加载小记。",
      pending ? "Loading memories…" : "Could not load memories.");
    return;
  }
  const matches = memoriesForDate(entries, selected, today);
  if (celebrating) celebration.show(matches, state.content, today, state.canWrite);
  else celebration.clear();
  const view = memoryPage(matches, state.page, 12);
  state.page = view.page;
  sharedText(status, "真实记录 " + view.total + " 篇", view.total + " saved memories");
  const rows = lifeNode("div", "date-memory-list");
  rows.append(...view.items.map(note => memoryRow(note, state.open)));
  if (!view.total && !celebrating) rows.append(lifeLabel("p", "life-hint",
    "还没有这一天的真实小记。", "No saved memories for this date yet."));
  replacePage(list, rows, view, selectPage);
}

function returnToDate(host, id, mode) {
  if (!id) return;
  const root = host.parentElement;
  const selector = '[data-date-id="' + CSS.escape(id) + '"]';
  const action = root.querySelector(selector + ' [data-date-action="' + mode + '"]');
  const fallback = root.querySelector("[data-date-add]:enabled");
  (action && !action.disabled ? action : fallback)?.focus();
}

function bindDismissal(host, state, draw) {
  host.querySelector("[data-review-close]").onclick = () => {
    const id = state.selected?.id;
    state.selected = null;
    draw();
    returnToDate(host, id, state.mode);
  };
  window.addEventListener("journal:view", () => {
    if (state.mode !== "celebrate" || !state.selected || !host.parentElement.closest("[hidden]")) {
      return;
    }
    state.selected = null;
    draw();
  });
}

export function mountDateMemories(host, callbacks) {
  const state = { selected: null, entries: [], today: "", page: 0, language: "",
    mode: "review", canWrite: false, content: "loading", open: callbacks.open,
    heading: host.querySelector("[data-review-title]"),
    list: host.querySelector("[data-review-list]"),
    status: host.querySelector("[data-review-count]"),
    celebration: mountDateCelebration(host.querySelector("[data-date-celebration]"), callbacks) };
  const draw = () => drawReview(host, state, next => { state.page = next; draw(); });
  bindDismissal(host, state, draw);
  return {
    select(item, day, mode) {
      if (mode === "celebrate" && !canCelebrateDate(item)) return;
      state.selected = item;
      state.today = day;
      state.page = 0;
      state.mode = mode;
      draw();
      state.heading.focus({ preventScroll: true });
      host.scrollIntoView({ block: "nearest" });
    },
    entries(notes) { state.entries = notes; if (state.selected) draw(); },
    status(next) {
      if (state.content === next) return;
      state.content = next;
      if (state.selected) draw();
    },
    update(items, day, allowed, canWrite) {
      const writeChanged = state.canWrite !== canWrite;
      state.canWrite = canWrite;
      if (!state.selected) return;
      const item = allowed ? items.find(item => item.id === state.selected.id) : null;
      const next = state.mode === "celebrate" && !canCelebrateDate(item) ? null : item;
      const language = document.documentElement.lang;
      const changed = JSON.stringify(next) !== JSON.stringify(state.selected) ||
        state.today !== day || state.language !== language || writeChanged;
      state.selected = next;
      state.today = day;
      state.language = language;
      if (changed) draw();
    }
  };
}
