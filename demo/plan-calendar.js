import { calendarDays } from "./life-model.js";
import { lifeNode, lifePhrase } from "./life-ui.js";

function dayCell(day, state, choose) {
  if (!day) return lifeNode("span", "life-calendar-blank");
  const matches = state.data?.items.filter(item => item.date === day) || [];
  const button = lifeNode("button", "life-calendar-day", null, true);
  button.type = "button";
  button.dataset.day = day;
  button.setAttribute("aria-pressed", String(state.scope === "day" && state.day === day));
  if (day === state.data?.today) button.setAttribute("aria-current", "date");
  button.setAttribute("aria-label", day + lifePhrase("，计划 ", ", plans: ") + matches.length);
  button.append(lifeNode("span", "", Number(day.slice(-2)), true));
  if (matches.length) {
    const dot = lifeNode("span", "life-calendar-dot");
    dot.dataset.done = String(matches.every(item => item.done));
    dot.setAttribute("aria-hidden", "true");
    button.append(dot);
  }
  button.addEventListener("click", () => choose(day));
  return button;
}

export function renderCalendar(root, state, choose) {
  root.querySelector("[data-plan-month]").textContent = state.month;
  const grid = root.querySelector("[data-plan-calendar]");
  grid.replaceChildren(...calendarDays(state.month).map(day => dayCell(day, state, choose)));
  for (const button of root.querySelectorAll("[data-plan-scope]")) {
    button.setAttribute("aria-pressed", String(state.scope === button.dataset.planScope));
  }
}
