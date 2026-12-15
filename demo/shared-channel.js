import { accessState, apiFetch, can, canReadPrivate } from "./access.js";
import { createSharedPoller, sharedRootsVisible } from "./shared-poll.js";

let poller;

export function registerSharedPanel(channel) {
  poller ||= createSharedPoller(window, document);
  return poller.register(channel);
}

function identity(partnerOnly) {
  const user = accessState().user;
  if (!canReadPrivate() || !user) return null;
  if (partnerOnly && !["longlong", "jingjing"].includes(user.slot)) return null;
  return JSON.stringify([user.id, user.slot]);
}

export function sharedText(node, cn, en) {
  if (node.getAttribute("translate") !== "no") node.setAttribute("translate", "no");
  const next = document.documentElement.lang === "en" ? en : cn;
  if (node.textContent !== next) node.textContent = next;
}

export function sharedStamp(value) {
  return value ? new Date(value + 28800000).toISOString().slice(0, 16).replace("T", " ") : "";
}

function feedback(error) {
  if (error.status === 409) return ["记录已变化，正在重新同步。", "Changed. Syncing again."];
  if (error.status === 429) return ["稍等一下再互动。", "Give it a little moment."];
  if (error.status === 403 || error.status === 401) return ["当前账号没有权限。", "Access denied."];
  return ["暂时无法同步，请重试。", "Could not sync. Please retry."];
}

function paint(state) {
  const { config } = state;
  config.render(state.data, { busy: Boolean(state.inFlight),
    writing: state.inFlight === "write", fresh: state.fresh, member: !!state.identity,
    identity: state.identity,
    editable: !!state.identity && state.fresh && can(config.permission || "notesEdit"),
    message: state.message });
  if (config.fastWhen) poller?.refresh();
}

function updateIdentity(state) {
  const next = identity(state.config.partnerOnly);
  if (next !== state.identity) {
    state.identity = next;
    state.version++;
    state.inFlight = null;
    state.fresh = false;
    state.data = null;
    state.message = null;
    state.failures = 0;
    state.lastPoll = null;
    paint(state);
  }
  return Boolean(next);
}

function current(state, version) {
  return state.version === version && state.identity === identity(state.config.partnerOnly) &&
    Boolean(state.identity);
}

async function request(state, change) {
  if (!updateIdentity(state) || state.inFlight) return false;
  const { config } = state;
  if (change) {
    const permission = config.permissionFor?.(change) || config.permission || "notesEdit";
    if (!state.fresh || !state.data || !can(permission)) return false;
  }
  state.inFlight = change ? "write" : "read";
  const version = ++state.version;
  paint(state);
  try {
    const options = change ? { method: "PUT",
      body: JSON.stringify({ revision: state.data.revision, ...change }) } : {};
    const result = await apiFetch(config.path, options);
    if (!current(state, version)) return;
    const data = result?.[config.field];
    if (!data || typeof data !== "object" || !Object.hasOwn(data, "revision")) {
      throw new Error("Invalid shared state");
    }
    state.data = data;
    if (Number.isFinite(result.now)) state.data = { ...data, now: result.now };
    state.failures = 0;
    state.fresh = true;
    state.message = change ? ["已同步。", "Saved together."] : null;
    return true;
  } catch (error) {
    if (!current(state, version)) return;
    state.fresh = false;
    if (!change) state.failures = Math.min(state.failures + 1, 5);
    if (error.status === 401 || error.status === 403) state.data = null;
    state.message = feedback(error);
    return false;
  } finally {
    if (current(state, version)) {
      state.inFlight = null;
      paint(state);
    }
  }
}

export function mountSharedChannel(config) {
  const state = { config, identity: null, version: 0, inFlight: null, fresh: false,
    data: null, message: null, lastPoll: null, failures: 0 };
  const roots = [config.root, ...(config.additionalRoots || [])];
  const fast = () => Boolean(state.identity && state.fresh &&
    config.fastWhen?.(state.data) && sharedRootsVisible(roots, document));
  const sync = force => {
    if (!updateIdentity(state) || !sharedRootsVisible(roots, document) || state.inFlight) return;
    const now = Date.now();
    const backoff = state.failures ? Math.min(60000, 4000 * 2 ** state.failures) : 0;
    const pollMs = Math.max(backoff, fast() ? 1000 : config.fastWhen ? 4000 : config.pollMs || 0);
    if (!force && pollMs && state.lastPoll != null &&
        now - state.lastPoll < pollMs - 100) return;
    state.lastPoll = now;
    request(state);
  };
  paint(state);
  registerSharedPanel({ sync, fast, render: () => paint(state) });
  return { sync: () => sync(true), put: change => request(state, change) };
}
