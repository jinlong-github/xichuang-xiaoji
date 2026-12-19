// Generated from demo/date-model.js. Do not edit.
const { validDay, daysBetween } = require("./life-model.js");
const { beijingDay } = require("./story-time.js");
const { encounterAt } = require("./participants.js");

const dateKinds = Object.freeze([
  { id: "birthday", cn: "生日", en: "Birthday", icon: "✿" },
  { id: "anniversary", cn: "纪念日", en: "Anniversary", icon: "♡" },
  { id: "reunion", cn: "见面", en: "Reunion", icon: "⌂" },
  { id: "trip", cn: "旅行", en: "Trip", icon: "✈" },
  { id: "festival", cn: "节日", en: "Special day", icon: "✦" },
  { id: "other", cn: "其他", en: "Other", icon: "◇" }
]);
const milestones = [30, 50, 100, 200, 365, 520, 1000, 1314];
const dateLimit = 50;

function problem(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function nameValue(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 60) {
    problem(400, "请填写有效的日期名称，最多 60 字。");
  }
  return value.trim();
}

function validMonthDay(month, day) {
  return Number.isInteger(month) && Number.isInteger(day) &&
    validDay("2000-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0"));
}

function annualFields(value) {
  if (!validMonthDay(value?.month, value?.day)) problem(400, "这个月份没有这一天。");
  return { name: nameValue(value.name), month: value.month, day: value.day };
}

function dateFields(input) {
  const name = nameValue(input.name);
  if (!dateKinds.some(kind => kind.id === input.kind)) problem(400, "请选择有效的日期类型。");
  if (input.repeat === "annual") {
    return { ...annualFields(input), kind: input.kind, repeat: "annual" };
  }
  if (input.repeat !== "once" || !validDay(input.date)) problem(400, "请选择有效的日期。");
  return { name, kind: input.kind, repeat: "once", date: input.date };
}

function changeDates(items, input, id) {
  if (input.action === "add") {
    if (items.length >= dateLimit) problem(409, "特别日子数量已达上限。");
    return [...items, { ...dateFields(input), id }];
  }
  if (!["edit", "remove"].includes(input.action)) problem(400, "请选择有效的日期操作。");
  const old = items.find(item => item.id === input.id);
  if (!old) problem(409, "日期已变化，请同步后重试。");
  if (old.kind === "anniversary" && (input.action === "remove" || input.kind !== "anniversary")) {
    problem(409, "纪念日必须保留，可修改但不可删除或改为其他类型。");
  }
  if (input.action === "remove") return items.filter(item => item.id !== input.id);
  const next = { ...dateFields(input), id: input.id };
  return items.map(item => item.id === next.id ? next : item);
}

function dateAt(year, month, day) {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1, Math.min(last, day))).toISOString().slice(0, 10);
}

function dateOccurrence(item, year) {
  return item.repeat === "annual" ? dateAt(year, item.month, item.day) : item.date;
}

function annualTarget(month, day, today) {
  const year = Number(today.slice(0, 4));
  const candidate = dateAt(year, month, day);
  return candidate >= today ? candidate : dateAt(year + 1, month, day);
}

function dateCountdown(item, today) {
  const target = item.repeat === "annual" ? annualTarget(item.month, item.day, today) : item.date;
  return { ...item, target, days: daysBetween(today, target) };
}

function canCelebrateDate(item) {
  return item?.kind === "anniversary" && item.days === 0;
}

function orderedDates(items, today) {
  return items.map(item => dateCountdown(item, today)).sort((a, b) =>
    Number(a.days < 0) - Number(b.days < 0) ||
    (a.days < 0 ? b.days - a.days : a.days - b.days) || a.id.localeCompare(b.id));
}

function encounterDates(today, origin = encounterAt.slice(0, 10)) {
  const elapsed = Math.max(0, daysBetween(origin, today));
  const milestone = milestones.find(day => day >= elapsed) || Math.ceil(elapsed / 1000) * 1000;
  const instant = Date.parse(origin + "T00:00:00Z") + milestone * 86400000;
  const anniversary = { id: "encounter", name: "相遇纪念日", kind: "anniversary",
    repeat: "annual", month: Number(origin.slice(5, 7)), day: Number(origin.slice(8, 10)),
    fixed: true, englishName: "Meeting anniversary" };
  const marker = { id: "milestone", name: "相遇 " + milestone + " 天", kind: "anniversary",
    repeat: "once", date: new Date(instant).toISOString().slice(0, 10),
    fixed: true, englishName: milestone + " days since we met" };
  return [anniversary, marker];
}

function dateView(record, now = Date.now()) {
  return { items: record.value?.items || [], today: beijingDay(new Date(now)),
    revision: record.revision ?? null };
}

module.exports = {
  dateKinds,
  dateLimit,
  validMonthDay,
  changeDates,
  dateOccurrence,
  annualTarget,
  dateCountdown,
  canCelebrateDate,
  orderedDates,
  encounterDates,
  dateView
};
