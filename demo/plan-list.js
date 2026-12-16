import { planKinds, planPermission } from "./life-model.js";
import { lifeNode, lifeLabel, lifeAction, lifeAllowed } from "./life-ui.js";
import { can } from "./access.js";
import { sharedText } from "./shared-channel.js";

export function planStatus(item, today) {
  return item.done ? "done" : item.date < today ? "overdue" : "open";
}

function statusLabel(status) {
  if (status === "done") return ["已完成", "Completed"];
  if (status === "overdue") return ["待回顾", "Past due"];
  return ["待完成", "Open"];
}

function planCard(item, today, actions) {
  const card = lifeNode("article", "life-plan-card");
  card.dataset.planId = item.id;
  card.dataset.status = planStatus(item, today);
  const kind = planKinds.find(kind => kind.id === item.kind);
  const date = lifeNode("time", "life-plan-date", item.date, true);
  date.dateTime = item.date;
  const header = lifeNode("div", "life-plan-meta");
  header.append(date, lifeLabel("span", "life-kind", kind.icon + " " + kind.cn,
    kind.icon + " " + kind.en));
  const status = lifeLabel("span", "life-plan-status", ...statusLabel(card.dataset.status));
  header.append(status);
  card.append(header, lifeNode("h4", "", item.title, true));
  if (item.place) card.append(lifeNode("p", "life-plan-place", item.place, true));
  if (item.detail) card.append(lifeNode("p", "life-plan-detail", item.detail, true));
  const controls = lifeNode("div", "room-actions");
  const toggle = lifeAction(item.done ? "重新打开" : "完成", item.done ? "Reopen" : "Complete",
    "toggle", () => actions.toggle(item));
  controls.append(toggle, lifeAction("编辑", "Edit", "edit", () => actions.edit(item)),
    lifeAction("删除", "Delete", "remove", () => actions.remove(item)));
  if (item.done) {
    controls.append(lifeAction("写成回忆", "Write a memory", "memory", () => actions.memory(item)));
  }
  card.append(controls);
  return card;
}

export function renderPlans(root, state, actions) {
  const items = state.data?.items || [];
  const visible = items.filter(item =>
    (state.scope === "all" || (state.scope === "month" && item.date.startsWith(state.month)) ||
      (state.scope === "day" && item.date === state.day)) &&
    (state.filter === "all" || (state.filter === "done" ? item.done :
      state.filter === "overdue" ? planStatus(item, state.data.today) === "overdue" : !item.done)));
  const heading = root.querySelector("[data-plan-list-title]");
  const name = state.scope === "all" ? ["全部计划", "All plans"] :
    state.scope === "month" ? [state.month + " 的计划", state.month + " plans"] :
      [state.day + " 的计划", "Plans for " + state.day];
  sharedText(heading, ...name);
  const jump = root.querySelector("[data-plan-jump]");
  jump.hidden = state.scope !== "day" || !visible.length;
  if (!jump.hidden) {
    const count = visible.length;
    sharedText(jump, "查看 " + count + " 项计划", "View " + count + (count === 1 ? " plan" : " plans"));
  }
  const list = root.querySelector("[data-plan-list]");
  if (!state.data) {
    list.replaceChildren(lifeLabel("p", "life-hint", "正在读取计划…", "Loading plans…"));
  } else if (!visible.length) {
    list.replaceChildren(lifeLabel("p", "life-hint", "还没有符合条件的计划。", "No matching plans."));
  } else list.replaceChildren(...visible.map(item => planCard(item, state.data.today, actions)));
}

// Drafting is local. A read may refresh the last accepted plan, but a plan write
// can change whether it is complete, so keep drafting locked during writes.
export function canDraftPlanMemory(meta) {
  return Boolean(meta?.member && meta.fresh && !meta.writing && can("notesCreate"));
}

export function syncPlanActions(root, meta) {
  for (const button of root.querySelectorAll("[data-plan-action]")) {
    const action = button.dataset.planAction;
    button.disabled = action === "memory" ? !canDraftPlanMemory(meta) :
      !lifeAllowed(meta, planPermission(action));
  }
}
