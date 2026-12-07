import { calendarDays } from "./life-model.js";
import { lifeNode, lifePhrase, lifeLabel } from "./life-ui.js";
import { calendarEvents } from "./calendar-events.js";
import { beijingDay } from "./story-time.js";

function dayCell(day, state, choose, dates) {
  if (!day) return lifeNode("span", "life-calendar-blank");
  const matches = state.data?.items.filter(item => item.date === day) || [];
  const button = lifeNode("button", "life-calendar-day", null, true);
  button.type = "button";
  button.dataset.day = day;
  button.setAttribute("aria-pressed", String(state.scope === "day" && state.day === day));
  if (day === state.data?.today) button.setAttribute("aria-current", "date");
  const special = dates.filter(item => item.target === day);
  const label = day + lifePhrase("，计划 ", ", plans: ") + matches.length;
  button.setAttribute("aria-label", label + lifePhrase("，特别日子 ", ", special dates: ") +
    special.length);
  button.append(lifeNode("span", "", Number(day.slice(-2)), true));
  if (matches.length) {
    const dot = lifeNode("span", "life-calendar-dot");
    dot.dataset.done = String(matches.every(item => item.done));
    dot.setAttribute("aria-hidden", "true");
    button.append(dot);
  }
  if (special.length) {
    button.dataset.special = String(special.length);
    const heart = lifeNode("span", "life-calendar-heart", "♥", true);
    heart.setAttribute("aria-hidden", "true");
    button.append(heart);
  }
  button.addEventListener("click", () => choose(day));
  return button;
}

function specialDates(root, state, dates) {
  const host = root.querySelector("[data-calendar-special]");
  const items = state.scope === "day" ? dates.filter(item => item.target === state.day) : dates;
  host.replaceChildren();
  if (!items.length) return;
  const heading = lifeLabel("strong", "", "特别的日子", "Special dates");
  const list = lifeNode("ul");
  for (const item of items) {
    const row = lifeNode("li");
    const label = item.fixed ? lifeLabel("span", "", item.name, item.englishName) :
      lifeNode("span", "", item.name, true);
    const link = lifeNode("a", "", null);
    link.href = "#day";
    const time = lifeNode("time", "", item.target.slice(5), true);
    time.dateTime = item.target;
    link.append(time, label);
    row.append(link);
    list.append(row);
  }
  host.append(heading, list);
}

export function renderCalendar(root, state, choose) {
  root.querySelector("[data-plan-month]").textContent = state.month;
  const grid = root.querySelector("[data-plan-calendar]");
  const today = state.data?.today || beijingDay();
  const visible = state.meta?.member && state.dateMeta?.fresh &&
    state.dateMeta.identity === state.meta.identity;
  const dates = calendarEvents(visible ? state.dates?.items || [] : [], state.month, today);
  grid.replaceChildren(...calendarDays(state.month).map(day => dayCell(day, state, choose, dates)));
  specialDates(root, state, dates);
  for (const button of root.querySelectorAll("[data-plan-scope]")) {
    button.setAttribute("aria-pressed", String(state.scope === button.dataset.planScope));
  }
}
