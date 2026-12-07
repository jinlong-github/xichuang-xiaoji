import test from "node:test";
import assert from "node:assert/strict";
import { calendarEvents, datePlan, planMemory, wishPlan } from "../demo/calendar-events.js";
import { changePlans } from "../demo/life-model.js";

test("calendar shows annual occurrences in browsed years without mutating dates", () => {
  const leap = { id: "leap", name: "Leap anniversary", kind: "anniversary",
    repeat: "annual", month: 2, day: 29 };
  const once = { id: "trip", name: "Trip", kind: "trip", repeat: "once", date: "2027-02-09" };
  const items = [leap, once];
  const before = structuredClone(items);
  const old = calendarEvents(items, "2027-02", "2026-12-07");
  assert.deepEqual(old.filter(item => !item.fixed).map(item => item.target),
    ["2027-02-09", "2027-02-28"]);
  const next = calendarEvents(items, "2028-02", "2026-12-07");
  assert.equal(next.find(item => item.id === "leap").target, "2028-02-29");
  assert.ok(!next.some(item => item.id === "trip"));
  assert.deepEqual(items, before);
  assert.equal(calendarEvents(items, "2028-99", "2026-12-07").length, 0);
});

test("wish and date prompts preserve content and create no records until confirmation", () => {
  const wish = { title: "想".repeat(120), detail: "计划".repeat(300) };
  const prompt = wishPlan(wish);
  const [plan] = changePlans([], { action: "add", date: "2027-02-09", ...prompt },
    "longlong", 1, "one");
  assert.equal(plan.title, wish.title);
  assert.equal(plan.detail, wish.detail);
  assert.equal(plan.done, false);
  const date = datePlan({ name: "旅行", kind: "trip", target: "2027-05-01" });
  assert.deepEqual(date, { title: "旅行", date: "2027-05-01", kind: "trip" });
  assert.deepEqual(planMemory({ ...plan, done: true, place: "海边" }),
    { title: wish.title, date: "2027-02-09", place: "海边" });
});
