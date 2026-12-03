import { questions, dateIdeas } from "./together-data.js";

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

function renderRitual(card, state, day) {
  const text = dailyChoice(state.pool, day, state.offset);
  const value = text[document.documentElement.lang === "en" ? 1 : 0];
  const target = card.querySelector("[data-ritual-text]");
  if (target.textContent !== value) target.textContent = value;
}

function setDate(host, day) {
  const date = new Date(day * dayMilliseconds).toISOString().slice(0, 10);
  const time = host.querySelector("[data-together-date]");
  time.dateTime = date;
  time.textContent = date.replaceAll("-", " · ");
}

function bindRitual(card, state, sync, write) {
  card.querySelector("[data-ritual-next]").addEventListener("click", () => {
    sync();
    state.offset++;
    renderRitual(card, state, state.day);
  });
  card.querySelector("[data-ritual-write]").addEventListener("click", () => {
    sync();
    const item = dailyChoice(state.pool, state.day, state.offset);
    const language = document.documentElement.lang === "en" ? 1 : 0;
    write(item[language]);
  });
}

export function mountTogether(host, write) {
  if (!host || host.dataset.mounted === "true") return;
  host.dataset.mounted = "true";
  const states = [...host.querySelectorAll("[data-ritual]")].map(card => ({
    card, pool: card.dataset.ritual === "question" ? questions : dateIdeas,
    day: null, offset: 0
  }));
  const sync = () => {
    const day = dayNumber();
    setDate(host, day);
    for (const state of states) {
      if (state.day !== day) state.offset = 0;
      state.day = day;
      renderRitual(state.card, state, day);
    }
  };
  states.forEach(state => bindRitual(state.card, state, sync, write));
  window.addEventListener("journal:language", sync);
  window.addEventListener("focus", sync);
  window.addEventListener("pageshow", sync);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
  const timer = setInterval(() => {
    if (!document.hidden && states[0]?.day !== dayNumber()) sync();
  }, 30000);
  window.addEventListener("pagehide", event => {
    if (!event.persisted) clearInterval(timer);
  });
  sync();
}
