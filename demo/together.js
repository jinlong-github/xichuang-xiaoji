import { questions, dateIdeas } from "./together-data.js";
import { canReadPrivate } from "./access.js";
import { mountSharedChannel, sharedText } from "./shared-channel.js";
import { mountDailyAnswers } from "./daily-answer-ui.js";

const dayMilliseconds = 86400000;
const beijingOffset = 8 * 3600000;

export function dayNumber(now = Date.now()) {
  return Math.floor((now + beijingOffset) / dayMilliseconds);
}

export function dailyChoice(pool, day, offset = 0) {
  if (!pool.length) return undefined;
  const index = ((day + offset) % pool.length + pool.length) % pool.length;
  return pool[index];
}

function localToday(state) {
  const day = dayNumber();
  if (state.local.day !== day) state.local = { day, question: 0, date: 0 };
  return state.local;
}

function choice(state) {
  return state.meta.member && state.shared ? state.shared : localToday(state);
}

function draw(state) {
  const value = choice(state);
  const { member, editable, busy, fresh, message } = state.meta;
  const date = new Date(value.day * dayMilliseconds).toISOString().slice(0, 10);
  const time = state.host.querySelector("[data-together-date]");
  time.dateTime = date;
  time.textContent = date.replaceAll("-", " · ");
  for (const { card, kind, pool } of state.cards) {
    const item = dailyChoice(pool, value.day, value[kind]);
    sharedText(card.querySelector("[data-ritual-text]"), ...item);
    card.querySelector("[data-ritual-next]").disabled = member && (!editable || busy);
    card.querySelector("[data-ritual-write]").disabled = canReadPrivate() && (!fresh || busy);
  }
  const label = member ? message || (busy ? ["正在同步共同话题…", "Syncing shared prompts…"] :
    ["两人共享今日选择。", "Today's choices are shared."]) :
    ["示例模式，换题仅本次有效。", "Sample mode; choices are local."];
  sharedText(state.host.querySelector("[data-ritual-sync-status]"), ...label);
  state.answers?.(value);
}

function bindCard(state, entry, write) {
  const { card, kind, pool } = entry;
  card.querySelector("[data-ritual-next]").addEventListener("click", () => {
    if (state.meta.member) {
      if (state.shared) state.channel.put({ kind, day: state.shared.day });
    } else {
      const local = localToday(state);
      local[kind] = (local[kind] + 1) % pool.length;
      draw(state);
    }
  });
  card.querySelector("[data-ritual-write]").addEventListener("click", () => {
    if (!state.meta.fresh || state.meta.busy) return;
    const value = choice(state);
    const item = dailyChoice(pool, value.day, value[kind]);
    write(item[document.documentElement.lang === "en" ? 1 : 0]);
  });
}

export function mountTogether(host, write) {
  if (!host || host.dataset.mounted === "true") return;
  host.dataset.mounted = "true";
  const state = { host, shared: null, local: { day: dayNumber(), question: 0, date: 0 },
    meta: { member: false, busy: false, fresh: false, editable: false },
    cards: [...host.querySelectorAll("[data-ritual]")].map(card => ({
      card, kind: card.dataset.ritual,
      pool: card.dataset.ritual === "question" ? questions : dateIdeas
    })) };
  state.cards.forEach(entry => bindCard(state, entry, write));
  state.answers = mountDailyAnswers(host.querySelector('[data-ritual="question"]'), write);
  state.channel = mountSharedChannel({ root: host, path: "/api/room/ritual", field: "ritual",
    render: (data, meta) => { state.shared = data; state.meta = meta; draw(state); } });
  let timer;
  const start = () => {
    if (timer == null) timer = setInterval(() => {
      if (!document.hidden && !state.meta.member) draw(state);
    }, 30000);
  };
  window.addEventListener("pageshow", start);
  window.addEventListener("pagehide", () => { clearInterval(timer); timer = null; });
  start();
}
