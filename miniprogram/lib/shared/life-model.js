// Generated from demo/life-model.js. Do not edit.
const { beijingDay } = require("./story-time.js");

const planKinds = Object.freeze([
  { id: "date", cn: "约会", en: "Date", icon: "♡" },
  { id: "trip", cn: "旅行", en: "Trip", icon: "✈" },
  { id: "life", cn: "生活", en: "Everyday", icon: "⌂" },
  { id: "special", cn: "重要日子", en: "Special day", icon: "✦" }
]);
const moods = Object.freeze([
  { id: "happy", cn: "开心", en: "Happy", icon: "☀" },
  { id: "calm", cn: "平静", en: "Calm", icon: "☁" },
  { id: "tired", cn: "疲惫", en: "Tired", icon: "☾" },
  { id: "miss", cn: "想你", en: "Missing you", icon: "♡" },
  { id: "low", cn: "低落", en: "Low", icon: "☂" }
]);

function problem(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function validDay(value) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

function text(value, limit, required = false) {
  if (typeof value !== "string" || value.length > limit || (required && !value.trim())) {
    problem(400, "请填写有效内容，且不要超过字数限制。");
  }
  return value.trim();
}

function planPermission(action) {
  if (action === "add") return "notesCreate";
  if (["edit", "toggle"].includes(action)) return "notesEdit";
  if (action === "remove") return "notesDelete";
  problem(400, "请选择有效的计划操作。");
}

function planFields(input) {
  if (!validDay(input.date)) problem(400, "日期无效。");
  if (!planKinds.some(kind => kind.id === input.kind)) problem(400, "计划类型无效。");
  return { date: input.date, kind: input.kind, title: text(input.title, 120, true),
    place: text(input.place ?? "", 80), detail: text(input.detail ?? "", 600) };
}

function changePlans(items, input, slot, now, id) {
  planPermission(input.action);
  if (input.action === "add") {
    if (items.length >= 100) problem(409, "计划数量已达上限。");
    return [...items, { ...planFields(input), id, createdBy: slot, createdAt: now,
      done: false, completedAt: null }];
  }
  const old = items.find(item => item.id === input.id);
  if (!old) problem(409, "计划已变化，请同步后重试。");
  if (input.action === "remove") return items.filter(item => item.id !== old.id);
  let next;
  if (input.action === "edit") next = { ...old, ...planFields(input) };
  else {
    if (typeof input.done !== "boolean") problem(400, "完成状态无效。");
    next = { ...old, done: input.done,
      completedAt: input.done ? old.completedAt ?? now : null };
  }
  return items.map(item => item.id === old.id ? next : item);
}

function planView(record, now = Date.now()) {
  const items = [...(record.value?.items || [])].sort((a, b) =>
    a.date.localeCompare(b.date) || a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  return { items, today: beijingDay(new Date(now)), revision: record.revision ?? null };
}

function daysBetween(from, to) {
  return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000);
}

function nextPlan(items, today) {
  return items.filter(item => !item.done && item.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)[0] || null;
}

function calendarDays(month) {
  if (!validDay(month + "-01")) return [];
  const start = new Date(month + "-01T00:00:00Z");
  const offset = (start.getUTCDay() + 6) % 7;
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  return [...Array(offset).fill(null), ...Array.from({ length: end.getUTCDate() }, (_, i) =>
    month + "-" + String(i + 1).padStart(2, "0"))];
}

function shiftMonth(month, delta) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + delta);
  const next = date.toISOString().slice(0, 7);
  return validDay(next + "-01") ? next : month;
}

function recentDays(today, count = 7) {
  const time = Date.parse(today + "T00:00:00Z");
  return Array.from({ length: count }, (_, i) =>
    new Date(time - i * 86400000).toISOString().slice(0, 10));
}

function changeMood(entries, input, today) {
  if (input.day !== today) problem(409, "日期已变化，请同步后重试。");
  if (!["set", "clear"].includes(input.action)) problem(400, "请选择有效的心情操作。");
  const days = recentDays(today, 14);
  const next = entries.filter(entry => days.includes(entry.day) && entry.day !== today);
  if (input.action === "clear") return next;
  if (!moods.some(mood => mood.id === input.mood)) problem(400, "请选择有效的心情。");
  return [{ day: today, mood: input.mood, note: text(input.note ?? "", 100) }, ...next];
}

function moodView(own, other, today, ready, revision, pairVersion = null) {
  return { today, ready, revision, pairVersion,
    days: ready ? recentDays(today).map(day => ({ day,
      own: own.find(item => item.day === day) || null,
      other: other.find(item => item.day === day) || null })) : [] };
}

module.exports = {
  planKinds,
  moods,
  validDay,
  planPermission,
  changePlans,
  planView,
  daysBetween,
  nextPlan,
  calendarDays,
  shiftMonth,
  recentDays,
  changeMood,
  moodView
};
