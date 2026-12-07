import { dateKinds, orderedDates, encounterDates, canCelebrateDate } from "./date-model.js";
import { lifeNode, lifeLabel, lifeAction, lifeAllowed } from "./life-ui.js";
import { sharedText } from "./shared-channel.js";
import { datePlan } from "./calendar-events.js";

function countdownLabel(days) {
  if (days === 0) return ["就是今天", "Today"];
  const n = Math.abs(days);
  const suffix = n === 1 ? " day" : " days";
  return days > 0 ? ["还有 " + n + " 天", "In " + n + suffix] :
    ["已过 " + n + " 天", n + suffix + " ago"];
}

function dateCard(item, actions) {
  const card = lifeNode("article", "date-card");
  card.dataset.dateId = item.id;
  card.dataset.dateKind = item.kind;
  card.dataset.days = String(item.days);
  const kind = dateKinds.find(kind => kind.id === item.kind);
  const icon = lifeNode("span", "date-icon", kind.icon, true);
  icon.setAttribute("aria-hidden", "true");
  const copy = lifeNode("div", "date-copy");
  const meta = lifeLabel("span", "date-category", kind.cn, kind.en);
  const title = item.fixed ? lifeLabel("h3", "", item.name, item.englishName) :
    lifeNode("h3", "", item.name, true);
  const time = lifeNode("time", "", item.target, true);
  time.dateTime = item.target;
  const cycle = item.repeat === "annual" ? ["每年", "Yearly"] : ["一次", "Once"];
  const detail = lifeNode("div", "date-detail");
  detail.append(time, lifeLabel("span", "", ...cycle));
  copy.append(meta, title, detail);
  const counter = lifeLabel("strong", "date-count", ...countdownLabel(item.days));
  card.append(icon, copy, counter);
  const controls = lifeNode("div", "room-actions date-actions");
  controls.setAttribute("data-requires-private", "");
  const add = (cn, en, key, callback) => {
    const button = lifeAction(cn, en, null, callback);
    button.dataset.dateAction = key;
    controls.append(button);
  };
  if (canCelebrateDate(item)) add("打开心动回忆卡", "Open anniversary card", "celebrate",
    () => actions.review(item, "celebrate"));
  add("回顾回忆", "Revisit memories", "review", () => actions.review(item, "review"));
  if (item.days >= 0) add("安排计划", "Make a plan", "plan", () => actions.plan(datePlan(item)));
  if (!item.fixed) {
    add("编辑", "Edit", "edit", () => actions.edit(item));
    if (item.kind !== "anniversary") add("删除", "Delete", "remove", () => actions.remove(item));
  }
  card.append(controls);
  return card;
}

export function allDates(data, today) {
  return orderedDates([...encounterDates(today), ...(data?.items || [])], today);
}

export function renderDateCards(root, items, actions) {
  root.querySelector("[data-date-upcoming]").replaceChildren(
    ...items.filter(item => item.days >= 0).map(item => dateCard(item, actions)));
  const past = items.filter(item => item.days < 0);
  root.querySelector("[data-date-history]").hidden = past.length === 0;
  root.querySelector("[data-date-past]").replaceChildren(
    ...past.map(item => dateCard(item, actions)));
}

export function syncDateActions(root, meta) {
  const allowed = lifeAllowed(meta, "anniversaryManage");
  root.querySelector("[data-date-add]").disabled = !allowed;
  for (const button of root.querySelectorAll("[data-date-action]")) {
    const action = button.dataset.dateAction;
    button.disabled = ["review", "celebrate"].includes(action) ? !meta.member || !meta.fresh :
      action === "plan" ? !lifeAllowed(meta, "notesCreate") : !allowed;
  }
}

export function paintDateHome(root, data, today) {
  const next = allDates(data, today).find(item => item.days >= 0);
  const [cn, en] = countdownLabel(next.days);
  sharedText(root.querySelector("[data-date-home]"),
    next.name + " · " + cn, (next.englishName || next.name) + " · " + en);
}
