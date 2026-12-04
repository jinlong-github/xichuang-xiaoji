import { beijingDay } from "./story-time.js";
import { planPermission, shiftMonth } from "./life-model.js";
import { mountSharedChannel, sharedText } from "./shared-channel.js";
import { lifeAllowed, lifeNotice, lifePhrase } from "./life-ui.js";
import { renderCalendar } from "./plan-calendar.js";
import { renderPlans, syncPlanActions } from "./plan-list.js";

function formMode(state) {
  const { form, root, editing, meta, data } = state;
  const action = editing ? "edit" : "add";
  const conflict = Boolean(editing && data && data.revision !== editing.revision);
  const allowed = lifeAllowed(meta, planPermission(action));
  sharedText(root.querySelector("[data-plan-form-title]"),
    editing ? "编辑共同计划" : "安排下一次期待", editing ? "Edit a plan" : "Make a plan");
  sharedText(root.querySelector("[data-plan-save]"),
    editing ? "保存修改" : "加入日历", editing ? "Save changes" : "Add to calendar");
  root.querySelector("[data-plan-save]").disabled = !allowed || conflict;
  root.querySelector("[data-plan-cancel]").hidden = !editing;
  for (const control of form.querySelectorAll("input,select,textarea")) {
    control.disabled = !meta?.member;
  }
  sharedText(root.querySelector("[data-plan-edit-hint]"),
    conflict ? "计划已更新。保留草稿，请取消编辑后重新读取最新内容。" :
      !allowed && meta?.fresh && !meta.busy ? "当前没有此项操作权限。" : "",
    conflict ? "Plans changed. Keep your draft; cancel and reopen the current record." :
      !allowed && meta?.fresh && !meta.busy ? "This action is read-only." : "");
}

function resetForm(state) {
  state.editing = null;
  state.form.reset();
  state.form.elements.date.value = state.day || state.data?.today || beijingDay();
  formMode(state);
}

function beginEdit(state, item) {
  if (!lifeAllowed(state.meta, "notesEdit")) return;
  state.editing = { id: item.id, revision: state.data.revision };
  for (const field of ["title", "date", "kind", "place", "detail"]) {
    state.form.elements[field].value = item[field];
  }
  formMode(state);
  state.form.elements.title.focus();
}

function chooseDay(state, day) {
  state.day = day;
  state.scope = "day";
  if (!state.editing) state.form.elements.date.value = day;
  redraw(state);
  state.root.querySelector('[data-day="' + day + '"]')?.focus({ preventScroll: true });
}

function redraw(state) {
  const key = JSON.stringify([state.data, state.scope, state.day, state.month,
    state.filter, document.documentElement.lang]);
  if (state.renderKey !== key) {
    state.renderKey = key;
    renderCalendar(state.root, state, day => chooseDay(state, day));
    renderPlans(state.root, state, state.actions);
  }
  syncPlanActions(state.root, state.meta);
  formMode(state);
}

function paint(state, data, meta) {
  const identityChanged = state.identity !== meta.identity;
  const revoked = state.data && !data;
  state.data = data;
  state.meta = meta;
  if (identityChanged || revoked) {
    state.identity = meta.identity;
    state.day = null;
    state.scope = "all";
    state.filter = "all";
    state.root.querySelector("[data-plan-filter]").value = "all";
    state.month = (data?.today || beijingDay()).slice(0, 7);
    resetForm(state);
  }
  const items = data?.items || [];
  const done = items.filter(item => item.done).length;
  const overdue = items.filter(item => !item.done && item.date < data?.today).length;
  for (const [key, value] of [["open", items.length - done], ["done", done],
    ["overdue", overdue]]) {
    state.root.querySelector("[data-plan-" + key + "]").textContent = data ? value : "—";
  }
  lifeNotice(state.root.querySelector("[data-plan-status]"), meta,
    meta.fresh ? ["共同计划已同步。", "Shared plans are up to date."] :
      ["暂未同步。", "Not synced yet."]);
  redraw(state);
}

async function submit(state, event) {
  event.preventDefault();
  const action = state.editing ? "edit" : "add";
  if (!lifeAllowed(state.meta, planPermission(action))) return;
  if (state.editing && state.data.revision !== state.editing.revision) return;
  const body = Object.fromEntries(new FormData(state.form));
  const input = { ...body, action, id: state.editing?.id };
  if (state.editing) input.revision = state.editing.revision;
  if (await state.channel.put(input)) {
    state.month = body.date.slice(0, 7);
    state.day = body.date;
    state.scope = "day";
    state.filter = "all";
    state.root.querySelector("[data-plan-filter]").value = "all";
    resetForm(state);
    redraw(state);
  }
}

function bindCalendar(state) {
  const { root } = state;
  for (const button of root.querySelectorAll("[data-month-step]")) {
    button.addEventListener("click", () => {
      state.month = shiftMonth(state.month, Number(button.dataset.monthStep));
      state.scope = "month";
      state.day = null;
      redraw(state);
    });
  }
  for (const button of root.querySelectorAll("[data-plan-scope]")) {
    button.addEventListener("click", () => {
      state.scope = button.dataset.planScope;
      state.day = null;
      redraw(state);
    });
  }
  root.querySelector("[data-plan-filter]").addEventListener("change", event => {
    state.filter = event.target.value;
    redraw(state);
  });
}

export function mountPlanner(root) {
  const state = { root, form: root.querySelector("[data-plan-form]"),
    month: beijingDay().slice(0, 7), scope: "all", filter: "all", day: null };
  state.actions = {
    edit: item => beginEdit(state, item),
    toggle: item => state.channel.put({ action: "toggle", id: item.id, done: !item.done }),
    remove: item => {
      if (window.confirm(lifePhrase("删除这项共同计划？", "Delete this shared plan?"))) {
        state.channel.put({ action: "remove", id: item.id });
      }
    }
  };
  state.form.addEventListener("submit", event => submit(state, event));
  root.querySelector("[data-plan-cancel]").addEventListener("click", () => resetForm(state));
  root.querySelector("[data-plan-sync]").addEventListener("click", () => state.channel.sync());
  bindCalendar(state);
  state.channel = mountSharedChannel({ root, path: "/api/room/plans", field: "plans",
    permissionFor: change => planPermission(change.action),
    render: (data, meta) => paint(state, data, meta) });
}
