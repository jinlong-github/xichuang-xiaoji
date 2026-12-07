import { dateOccurrence, encounterDates } from "./date-model.js";
import { validDay } from "./life-model.js";
import { encounterAt } from "./participants.js";

export function calendarEvents(items, month, today) {
  if (!validDay(month + "-01") || !validDay(today)) return [];
  const year = Number(month.slice(0, 4));
  const dates = [...encounterDates(today), ...items];
  return dates.map(item => ({ ...item, target: dateOccurrence(item, year) }))
    .filter(item => item.target.startsWith(month + "-") &&
      (!item.fixed || item.id !== "encounter" || item.target >= encounterAt.slice(0, 10)))
    .sort((a, b) => a.target.localeCompare(b.target) || a.id.localeCompare(b.id));
}

export function datePlan(item) {
  const kind = item.kind === "trip" ? "trip" : item.kind === "reunion" ? "date" : "special";
  return { title: item.name, date: item.target, kind };
}

export function wishPlan(wish) {
  return { title: wish.title, kind: "date", detail: wish.detail || "" };
}

export function planMemory(item) {
  return { title: item.title, date: item.date, place: item.place || "" };
}
