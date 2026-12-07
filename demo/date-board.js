import { beijingDay } from "./story-time.js";
import { validMonthDay } from "./date-model.js";
import { mountSharedChannel, sharedText } from "./shared-channel.js";
import { lifeAllowed, lifeNotice, lifePhrase } from "./life-ui.js";
import { dateBoardMarkup } from "./date-board-markup.js";
import { allDates, renderDateCards, syncDateActions, paintDateHome } from "./date-board-view.js";
import { mountDateMemories } from "./date-memories.js";

const permission = "anniversaryManage";
const path = "/api/room/dates";

function repeatFields(form) {
  const annual = form.elements.repeat.value === "annual";
  form.querySelector("[data-date-annual]").hidden = !annual;
  form.querySelector("[data-date-once]").hidden = annual;
  form.elements.month.disabled = !annual;
  form.elements.day.disabled = !annual;
  form.elements.date.disabled = annual;
}

function closeForm(state) {
  state.form.hidden = true;
  state.form.reset();
  state.form.elements.kind.disabled = false;
  state.editing = null;
  state.form.elements.day.setCustomValidity("");
  repeatFields(state.form);
}

function openForm(state, item = null) {
  if (!lifeAllowed(state.meta, permission)) return;
  closeForm(state);
  const { root, form } = state;
  state.editing = item ? { id: item.id, revision: state.data.revision } : null;
  const date = item?.date || state.today;
  form.elements.name.value = item?.name || "";
  form.elements.kind.value = item?.kind || "birthday";
  form.elements.kind.disabled = item?.kind === "anniversary";
  form.elements.repeat.value = item?.repeat || "annual";
  form.elements.month.value = item?.month || Number(date.slice(5, 7));
  form.elements.day.value = item?.day || Number(date.slice(8, 10));
  form.elements.date.value = date;
  repeatFields(form);
  form.hidden = false;
  sharedText(root.querySelector("[data-date-form-title]"), item ? "编辑日子" : "添加日子",
    item ? "Edit a date" : "Add a date");
  syncForm(state);
  form.elements.name.focus();
}

function syncForm(state) {
  const { root, meta, data, editing } = state;
  const stale = editing && data && editing.revision !== data.revision;
  root.querySelector("[data-date-save]").disabled = !lifeAllowed(meta, permission) ||
    Boolean(stale);
  sharedText(root.querySelector("[data-date-conflict]"),
    stale ? "日期已在其他页面更新，请取消后重新打开。" : "",
    stale ? "Dates changed elsewhere. Cancel and reopen this entry." : "");
}

function paint(state, data, meta) {
  const changed = state.identity !== meta.identity || (state.data && !data);
  state.identity = meta.identity;
  state.data = data;
  state.meta = meta;
  state.today = meta.fresh && data ? data.today : beijingDay();
  paintDateHome(state.home, meta.fresh ? data : null, state.today);
  if (changed) closeForm(state);
  const key = JSON.stringify([data, state.today, document.documentElement.lang]);
  if (state.renderKey !== key) {
    state.renderKey = key;
    state.items = allDates(data, state.today);
    renderDateCards(state.root, state.items, state.actions);
  }
  state.review.update(state.items, state.today,
    meta.member && meta.fresh && !changed, meta.member && meta.fresh && state.canWrite());
  syncDateActions(state.root, meta);
  syncForm(state);
  lifeNotice(state.root.querySelector("[data-date-status]"), meta,
    !meta.member ? ["登录授权账户后可管理自己的特别日子。", "Sign in to manage your dates."] :
      !meta.fresh ? ["暂未同步。", "Not synced yet."] :
        !meta.editable ? ["当前为只读。", "Read-only access."] : ["", ""]);
}

function formInput(state) {
  const form = state.form;
  const repeat = form.elements.repeat.value;
  const body = { action: state.editing ? "edit" : "add", id: state.editing?.id,
    name: form.elements.name.value.trim(), kind: form.elements.kind.value, repeat };
  if (state.editing) body.revision = state.editing.revision;
  if (repeat === "annual") {
    body.month = form.elements.month.valueAsNumber;
    body.day = form.elements.day.valueAsNumber;
    if (!validMonthDay(body.month, body.day)) {
      form.elements.day.setCustomValidity(lifePhrase("日期无效。", "Invalid date."));
    }
  } else body.date = form.elements.date.value;
  return body;
}

async function submit(state, event) {
  event.preventDefault();
  if (!lifeAllowed(state.meta, permission)) return;
  if (state.editing && state.editing.revision !== state.data.revision) return;
  const input = formInput(state);
  if (state.form.reportValidity() && await state.channel.put(input)) closeForm(state);
}

function bindEditor(state) {
  const { root, form } = state;
  root.querySelector("[data-date-add]").addEventListener("click", () => openForm(state));
  root.querySelector("[data-date-cancel]").addEventListener("click", () => closeForm(state));
  root.querySelector("[data-date-sync]").addEventListener("click", () => state.channel.sync());
  form.elements.repeat.addEventListener("change", () => repeatFields(form));
  form.addEventListener("input", () => form.elements.day.setCustomValidity(""));
  form.addEventListener("submit", event => submit(state, event));
  state.actions = {
    review: (item, mode) => {
      if (state.meta.member && state.meta.fresh) state.review.select(item, state.today, mode);
    },
    plan: prompt => {
      if (lifeAllowed(state.meta, "notesCreate")) state.plan(prompt);
    },
    edit: item => openForm(state, item),
    remove: item => {
      if (item.kind !== "anniversary" &&
        window.confirm(lifePhrase("删除这个特别日子？", "Delete this date?"))) {
        state.channel.put({ action: "remove", id: item.id });
      }
    }
  };
}

function watchLocalDay(state) {
  let timer = null;
  const refresh = () => {
    if (document.hidden || state.meta.fresh || state.today === beijingDay()) return;
    paint(state, state.data, state.meta);
  };
  const stop = () => { if (timer != null) clearInterval(timer); timer = null; };
  const start = () => {
    if (document.hidden) return;
    if (timer == null) timer = setInterval(refresh, 60000);
    refresh();
  };
  window.addEventListener("journal:view", refresh);
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());
  window.addEventListener("pageshow", start);
  window.addEventListener("pagehide", stop);
  start();
}

export function mountDateBoard(root, home, callbacks) {
  root.innerHTML = dateBoardMarkup;
  const review = mountDateMemories(root.querySelector("[data-date-review]"), callbacks);
  const state = { root, home, form: root.querySelector("[data-date-form]"), today: beijingDay(),
    review, ...callbacks };
  bindEditor(state);
  state.channel = mountSharedChannel({ root, additionalRoots: [home],
    path, field: "dates", permission,
    get pollMs() { return root.closest("[hidden]") ? 12000 : 4000; },
    render: (data, meta) => paint(state, data, meta) });
  watchLocalDay(state);
  return review;
}
