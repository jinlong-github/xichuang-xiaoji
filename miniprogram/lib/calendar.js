const { calendarDays, planKinds } = require("./shared/life-model");
const { dateOccurrence, orderedDates, dateKinds } = require("./shared/date-model");
const { beijingDay } = require("./shared/story-time");

function view(month, day, plans, dates) {
  const dateDays = dates.map(item => dateOccurrence(item, Number(month.slice(0, 4))));
  const calendar = calendarDays(month).map((date, index) => ({
    key: date || "empty-" + index, day: date || "", label: date?.slice(8) || "",
    hasItems: Boolean(date && (dateDays.includes(date) || plans.some(plan => plan.date === date)))
  }));
  return { calendar, dayPlans: plans.filter(plan => plan.date === day),
    upcoming: orderedDates(dates, beijingDay()).map(item => ({
      ...item,
      countdown: item.days === 0 ? "就是今天" :
        item.days > 0 ? "还有 " + item.days + " 天" : "已过去 " + -item.days + " 天"
    })) };
}

function dateState(form, kinds) {
  const fields = { name: form.title, kind: kinds[form.kind].id };
  const [, month, day] = form.date.split("-").map(Number);
  return form.annual ? { ...fields, month, day, repeat: "annual" } :
    { ...fields, date: form.date, repeat: "once" };
}

function editDate(item, year) {
  const date = item.repeat === "annual" ?
    "2000-" + String(item.month).padStart(2, "0") + "-" + String(item.day).padStart(2, "0") :
    dateOccurrence(item, year);
  return { type: "date", id: item.id, title: item.name, date,
    kind: dateKinds.findIndex(kind => kind.id === item.kind), annual: item.repeat === "annual" };
}

function editPlan(item) {
  return { type: "plan", id: item.id, title: item.title, date: item.date,
    kind: planKinds.findIndex(kind => kind.id === item.kind),
    place: item.place, detail: item.detail };
}

module.exports = { view, dateState, editDate, editPlan };
