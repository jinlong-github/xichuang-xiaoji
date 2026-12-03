import { accessState, apiFetch, can, canReadPrivate } from "./access.js";
import { knownDecor } from "./decor-catalog.js";
import { mountLoveWorld } from "./love-world.js";
import { decorText, makeDecorView, drawDecor } from "./decor-view.js";

const path = "/api/room/decor";

function actor() {
  const user = accessState().user;
  return canReadPrivate() && user ? JSON.stringify([user.id, user.slot]) : null;
}

function paint(state) {
  drawDecor(state.view, state.home, state.data, state.busy, state.fresh && can("notesEdit"));
}

function syncIdentity(state) {
  const identity = actor();
  if (identity !== state.identity) {
    state.identity = identity;
    state.version++;
    state.data = null;
    state.busy = false;
    state.fresh = false;
    state.pendingRefresh = false;
    decorText(state.view.status, "", "");
    paint(state);
  }
  return Boolean(identity);
}

function current(state, version) {
  return state.version === version && state.identity === actor() && Boolean(state.identity);
}

function visible(state) {
  return !document.hidden &&
    (!state.root.closest("[data-page]")?.hidden || !state.home.closest("[data-page]")?.hidden);
}

function readResult(result) {
  const value = result?.decor;
  if (!value || !Array.isArray(value.available) || !Array.isArray(value.earned) ||
    !Array.isArray(value.equipped) || !Number.isSafeInteger(value.progress?.memories) ||
    !Number.isSafeInteger(value.progress?.wishes)) throw new Error("Invalid room state");
  return { progress: value.progress, revision: value.revision, earned: knownDecor(value.earned),
    available: knownDecor(value.available), equipped: knownDecor(value.equipped) };
}

async function request(state, equipped) {
  if (!syncIdentity(state) || state.busy) return;
  const saving = Array.isArray(equipped);
  if (saving && (!state.fresh || !state.data || !can("notesEdit"))) return;
  state.busy = true;
  const version = ++state.version;
  decorText(state.view.status, saving ? "正在保存…" : "正在同步…",
    saving ? "Saving…" : "Syncing…");
  paint(state);
  try {
    const options = saving ? { method: "PUT",
      body: JSON.stringify({ equipped, revision: state.data.revision }) } : {};
    const result = await apiFetch(path, options);
    if (!current(state, version)) return;
    state.data = readResult(result);
    state.fresh = true;
    decorText(state.view.status, saving ? "已共同布置。" : "已同步最新小屋。",
      saving ? "Our room is decorated." : "Our room is up to date.");
  } catch (error) {
    if (!current(state, version)) return;
    state.fresh = false;
    if (error.status === 401 || error.status === 403) state.data = null;
    decorText(state.view.status, error.status === 409 ?
      "小屋已变化，请同步后再布置。" : "暂时无法同步，请重试。",
      error.status === 409 ? "The room changed. Sync before decorating." :
        "Could not sync. Please try again.");
  } finally {
    if (current(state, version)) {
      state.busy = false;
      paint(state);
      const pending = state.pendingRefresh;
      state.pendingRefresh = false;
      if (pending && visible(state)) request(state);
    }
  }
}

function toggle(state, id) {
  if (!state.fresh || !state.data?.available.includes(id) || !can("notesEdit")) return;
  const old = state.data.equipped;
  return request(state, old.includes(id) ? old.filter(value => value !== id) : [...old, id]);
}

function bindStudio(state) {
  const sync = () => {
    if (syncIdentity(state)) {
      paint(state);
      if (visible(state)) {
        if (state.busy) state.pendingRefresh = true;
        else request(state);
      }
    }
  };
  state.view.refresh.addEventListener("click", () => request(state));
  window.addEventListener("access:changed", sync);
  window.addEventListener("focus", sync);
  window.addEventListener("pageshow", sync);
  window.addEventListener("journal:changed", sync);
  window.addEventListener("room:wishes-changed", sync);
  document.addEventListener("visibilitychange", sync);
  sync();
  return sync;
}

export function mountDecorStudio(root, home) {
  if (!root || !home || root.dataset.mounted === "true") return;
  root.dataset.mounted = "true";
  const state = { root, home, view: null, identity: null, version: 0, data: null,
    busy: false, fresh: false, pendingRefresh: false };
  state.view = makeDecorView(root, id => toggle(state, id));
  mountLoveWorld(state.view.preview);
  paint(state);
  return bindStudio(state);
}
