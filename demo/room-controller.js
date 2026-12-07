import { accessState, apiFetch, can, canReadPrivate } from "./access.js";
import { makeRoomView, roomNotice, drawWishes, drawLetters } from "./room-ui.js";
import { roomStatus, setWishMode } from "./room-ui.js";
import { wishPlan } from "./calendar-events.js";

const controllers = new WeakMap();
const wishPath = "/api/room/wishes";
const letterPath = "/api/room/letters";
const confirmAction = (cn, en) => window.confirm(document.documentElement.lang === "en" ? en : cn);

function current(state) {
  const user = accessState().user;
  return controllers.get(state.root) === state && state.root.contains(state.view.shell) &&
    canReadPrivate() && user?.id === state.identity && user.slot === state.slot;
}

function syncForm(form, state, permission) {
  form.dataset.readonly = String(!can(permission));
  for (const control of form.querySelectorAll("input,textarea,button")) {
    control.disabled = state.busy || (control.type === "submit" &&
      (state.loading || !can(permission)));
  }
}

function syncControls(state) {
  if (!current(state)) return;
  const { view } = state;
  view.refresh.disabled = state.busy || state.loading;
  syncForm(view.wishForm, state, state.editing ? "notesEdit" : "notesCreate");
  syncForm(view.letterForm, state, "notesCreate");
  for (const button of view.shell.querySelectorAll("[data-room-permission]")) {
    button.disabled = state.busy || state.loading || !can(button.dataset.roomPermission);
  }
}

function draw(state) {
  const { view } = state;
  drawWishes(view, state.wishes, {
    toggle: wish => changeWish(state, wish, { done: !wish.done }),
    edit: wish => beginEdit(state, wish), remove: wish => deleteWish(state, wish),
    plan: wish => { if (current(state) && can("notesCreate")) state.plan(wishPlan(wish)); }
  });
  if (view.partner) drawLetters(view, state.letters, letter => withdraw(state, letter));
  syncControls(state);
}

async function refresh(state) {
  if (!current(state) || state.busy || state.loading) return;
  state.loading = true;
  roomStatus(state.view.wishStatus, "正在读取…", "Loading…");
  if (state.view.partner) roomStatus(state.view.letterStatus, "正在读取…", "Loading…");
  syncControls(state);
  const [wishes, letters] = await Promise.allSettled([apiFetch(wishPath),
    state.view.partner ? apiFetch(letterPath) : Promise.resolve({ letters: [] })]);
  if (!current(state)) return;
  state.loading = false;
  const wishesOk = wishes.status === "fulfilled" && Array.isArray(wishes.value.wishes);
  const lettersOk = letters.status === "fulfilled" && Array.isArray(letters.value.letters);
  state.wishes = wishesOk ? wishes.value.wishes : [];
  state.letters = lettersOk ? letters.value.letters : [];
  roomStatus(state.view.wishStatus, wishesOk ? "" : "愿望暂时无法读取，请同步重试。",
    wishesOk ? "" : "Could not load wishes. Refresh to try again.");
  roomStatus(state.view.letterStatus, lettersOk ? "" : "信箱暂时无法读取，请同步重试。",
    lettersOk ? "" : "Could not load letters. Refresh to try again.");
  draw(state);
}

function responseError(status, error, sending) {
  if (error.status === 409) roomStatus(status, "内容已变化，请同步后重新确认。",
    "The record changed. Refresh and confirm before trying again.");
  else if (error.status === 401 || error.status === 403) roomStatus(status,
    "当前权限不足，请检查账号。", "Access is not available. Check your account.");
  else if (sending && (!error.status || error.status >= 500)) roomStatus(status,
    "发送结果未确认，文字已保留。请先同步信箱，避免重复寄出。",
    "Delivery is unconfirmed. Refresh the mailbox before trying again; your draft is kept.");
  else roomStatus(status, "操作未完成。" + error.message,
    "Could not save. " + error.message);
}

async function mutate(state, operation) {
  if (!current(state) || state.busy || state.loading || !can(operation.permission)) return;
  state.busy = true;
  syncControls(state);
  try {
    const response = await apiFetch(operation.path, { method: operation.method,
      body: JSON.stringify(operation.body) });
    if (!current(state)) return;
    operation.apply(response);
    if (operation.path.startsWith(wishPath)) {
      window.dispatchEvent(new Event("room:wishes-changed"));
    }
    roomStatus(operation.status, ...operation.success);
    draw(state);
  } catch (error) {
    if (current(state)) responseError(operation.status, error, operation.sending);
  } finally {
    state.busy = false;
    syncControls(state);
  }
}

function saveWish(state, wish) {
  state.wishes = [wish, ...state.wishes.filter(item => item.id !== wish.id)];
}

function resetWish(state) {
  state.editing = null;
  state.view.wishForm.reset();
  setWishMode(state.view, false);
  syncControls(state);
}

function beginEdit(state, wish) {
  if (!current(state) || state.busy || !can("notesEdit")) return;
  const { wishForm } = state.view;
  if (wishForm.elements.title.value || wishForm.elements.detail.value) {
    if (!confirmAction("放弃表单中尚未保存的修改？", "Discard the unsaved wish draft?")) return;
  }
  state.editing = wish;
  wishForm.elements.title.value = wish.title;
  wishForm.elements.detail.value = wish.detail;
  setWishMode(state.view, true);
  syncControls(state);
  wishForm.elements.title.focus();
}

function changeWish(state, wish, fields, reset = false) {
  return mutate(state, { path: wishPath + "/" + wish.id, method: "PATCH",
    permission: "notesEdit", body: { ...fields, revision: wish.revision },
    status: state.view.wishStatus, success: ["愿望已更新。", "Wish updated."], apply: result => {
      saveWish(state, result.wish);
      if (reset) resetWish(state);
    } });
}

function submitWish(state, event) {
  event.preventDefault();
  const form = state.view.wishForm;
  const fields = { title: form.elements.title.value.trim(), detail: form.elements.detail.value };
  if (!fields.title) return;
  if (state.editing) return changeWish(state, state.editing, fields, true);
  return mutate(state, { path: wishPath, method: "POST", permission: "notesCreate", body: fields,
    status: state.view.wishStatus, success: ["愿望已收藏。", "Wish saved."], apply: result => {
      saveWish(state, result.wish);
      resetWish(state);
    } });
}

function deleteWish(state, wish) {
  if (!confirmAction("删除这个共同愿望？", "Delete this shared wish?")) return;
  return mutate(state, { path: wishPath + "/" + wish.id, method: "DELETE",
    permission: "notesDelete", body: { revision: wish.revision }, status: state.view.wishStatus,
    success: ["愿望已删除。", "Wish deleted."], apply: () => {
      state.wishes = state.wishes.filter(item => item.id !== wish.id);
      if (state.editing?.id === wish.id) resetWish(state);
    } });
}

function send(state, event) {
  event.preventDefault();
  const form = state.view.letterForm;
  const body = { title: form.elements.title.value.trim(), message: form.elements.message.value };
  if (!state.view.partner || !body.title || !body.message.trim()) return;
  return mutate(state, { path: letterPath, method: "POST", permission: "notesCreate", body,
    status: state.view.letterStatus, sending: true, success: ["情书已寄出。", "Letter sent."],
    apply: result => { state.letters.unshift(result.letter); form.reset(); } });
}

function withdraw(state, letter) {
  if (!confirmAction("撤回后双方都将看不到这封情书，确定撤回？",
    "Withdraw this letter from both mailboxes?")) return;
  return mutate(state, { path: letterPath + "/" + letter.id, method: "DELETE",
    permission: "notesDelete", body: { revision: letter.revision }, status: state.view.letterStatus,
    success: ["情书已撤回。", "Letter withdrawn."], apply: () => {
      state.letters = state.letters.filter(item => item.id !== letter.id);
    } });
}

export function disposeSharedRoom(root) {
  controllers.delete(root);
  root.replaceChildren();
}

export function mountSharedRoom(root, plan) {
  if (!canReadPrivate()) { disposeSharedRoom(root); roomNotice(root); return; }
  const old = controllers.get(root);
  if (old && current(old)) { syncControls(old); refresh(old); return; }
  const { id: identity, slot } = accessState().user;
  const view = makeRoomView(root, slot);
  const state = { root, view, identity, slot, wishes: [], letters: [], editing: null, plan,
    busy: false, loading: false };
  controllers.set(root, state);
  view.refresh.addEventListener("click", () => refresh(state));
  view.cancel.addEventListener("click", () => resetWish(state));
  view.wishForm.addEventListener("submit", event => submitWish(state, event));
  view.letterForm.addEventListener("submit", event => send(state, event));
  refresh(state);
}
