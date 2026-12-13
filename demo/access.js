import { draftFor } from "./draft-cache.js";
import { permissionMask, permissionsFromMask, permissionLabel } from "./permissions.js";
import { previewMode, previewSlot } from "./preview-mode.js";

const listeners = new Set();
let pending;
let synchronizer;
let sessionVersion = 0;
let denialVersion = 0;
let state = Object.freeze({
  ready: false, authenticated: false, user: null, canWrite: false, canAdmin: false,
  canReadPrivate: false, permissions: permissionsFromMask(0),
  offline: !globalThis.location || globalThis.location.protocol === "file:" ||
    globalThis.document?.documentElement.dataset.offline === "true",
  error: ""
});

export function accessState() { return state; }
export function canWrite() { return state.ready && state.canWrite && !state.error; }
export function canReadPrivate() { return state.ready && state.canReadPrivate && !state.error; }
export function can(key) { return canReadPrivate() && state.permissions[key] === true; }

export function requireWrite() {
  if (canWrite()) return;
  const message = state.offline ? "离线版仅供浏览，请到在线网站登录后修改。" :
    "当前没有修改权限。请联系管理员开启需要的操作。";
  throw new Error(message);
}

export function requirePermission(key) {
  if (can(key)) return;
  if (state.offline) throw new Error("离线版仅供浏览，请使用在线网站。");
  throw new Error("当前没有「" + permissionLabel(key) + "」权限，请联系管理员。");
}

function updateAttributes() {
  const html = globalThis.document?.documentElement;
  if (html) {
    html.dataset.auth = state.canAdmin ? "admin" : state.canReadPrivate ? "member" : "guest";
    html.dataset.canCreate = String(can("notesCreate"));
    for (const [key, allowed] of Object.entries(state.permissions)) {
      html.dataset[key] = String(allowed);
    }
  }
  const entry = globalThis.document?.querySelector("#account-entry");
  if (entry && previewMode()) {
    entry.textContent = "本机试玩";
    entry.dataset.englishText = "Local preview";
    entry.setAttribute("aria-label", "本机试玩设置");
    entry.dataset.englishLabel = "Local preview settings";
    return;
  }
  if (entry) entry.textContent = state.canAdmin ? "管理员 · 账户" : state.canReadPrivate ?
    state.user.slot + (state.canWrite ? " · 账户" : " · 只读") :
    state.authenticated ? "游客 · 账户" : "游客 · 登录";
}

function applyAccess(value) {
  if (JSON.stringify(state) === JSON.stringify(value)) return;
  if (!value.error) draftFor(value.canReadPrivate ? value.user : null);
  state = Object.freeze(value);
  updateAttributes();
  listeners.forEach(callback => callback(state));
  globalThis.window?.dispatchEvent(new CustomEvent("access:changed", { detail: state }));
}

function unavailable(message) {
  applyAccess({ ready: true, authenticated: false, user: null, canWrite: false,
    canAdmin: false, canReadPrivate: false, permissions: permissionsFromMask(0),
    offline: false, error: message });
}

async function refreshRejectedSession() {
  sessionVersion++;
  denialVersion++;
  if (pending) await pending;
  let version;
  do {
    version = denialVersion;
    await refreshAccess();
  } while (version !== denialVersion);
}

async function recoverAccess(status, path) {
  if (status === 401) {
    sessionVersion++;
    unavailable("登录已失效，请重新登录。");
  }
  if (status === 403 && !path.startsWith("/api/session")) await refreshRejectedSession();
}

export async function apiFetch(path, options = {}) {
  if (!path.startsWith("/api/") || path.includes("\\")) throw new Error("无效的服务地址。");
  if (state.offline) throw new Error("离线版仅供浏览，请使用在线网站。");
  if (previewMode()) {
    const slot = previewSlot();
    const { previewFetch } = await import("./preview-api.js");
    if (slot !== previewSlot()) throw Error("体验角色已切换，请重试。");
    return previewFetch(path, options);
  }
  const headers = new Headers(options.headers || {});
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const signal = options.signal || AbortSignal.timeout(12000);
  const response = await fetch(path, { ...options, headers, signal,
    credentials: "same-origin", cache: "no-store", redirect: "error" });
  if (response.ok && response.status === 204) return {};
  const json = response.headers.get("Content-Type")?.includes("application/json");
  const value = json ? await response.json() : null;
  if (!response.ok || !json) {
    await recoverAccess(response.status, path);
    const error = new Error(value?.error?.message || value?.message ||
      (typeof value?.error === "string" ? value.error : "暂时无法连接服务，请稍后重试。"));
    error.status = response.status;
    throw error;
  }
  return value;
}

function normalizeSession(value) {
  const authenticated = value.authenticated === true && Boolean(value.user?.id);
  const user = authenticated ? value.user : null;
  const member = ["longlong", "jingjing"].includes(user?.slot) && user?.role === "member";
  const admin = user?.slot === "admin" && user?.role === "admin";
  const readable = value.canReadPrivate === true && (member || admin);
  const mask = readable && value.canWrite === true ? permissionMask(value.permissions) : 0;
  return { ready: true, authenticated, user, canWrite: value.canWrite === true && mask !== 0,
    canAdmin: value.canAdmin === true && admin && readable, canReadPrivate: readable,
    permissions: permissionsFromMask(mask), offline: false, error: "" };
}

async function loadSession() {
  const version = sessionVersion;
  if (state.offline) {
    applyAccess({ ...state, ready: true });
    return state;
  }
  try {
    let value = await apiFetch("/api/session");
    if (version !== sessionVersion) return state;
    if (value.canClaimAdmin === true) {
      await apiFetch("/api/session/claim-admin", { method: "POST", body: "{}" });
      if (version !== sessionVersion) return state;
      value = await apiFetch("/api/session");
    }
    if (version === sessionVersion) applyAccess(normalizeSession(value));
  } catch {
    if (version === sessionVersion) unavailable("账户服务暂不可用，当前仅可浏览。");
  }
  return state;
}

export function refreshAccess() {
  if (!pending) pending = loadSession().finally(() => { pending = undefined; });
  return pending;
}

function synchronize(force = false) {
  if (globalThis.document?.visibilityState === "hidden") return;
  if (force || state.authenticated || state.error) refreshAccess();
}

function startAccessSync() {
  if (synchronizer || state.offline || !globalThis.window) return;
  const timer = setInterval(() => synchronize(), 2000);
  timer.unref?.();
  const visible = () => synchronize(true);
  synchronizer = { timer, visible, window: globalThis.window, document: globalThis.document };
  synchronizer.window.addEventListener("focus", refreshAccess);
  synchronizer.document?.addEventListener?.("visibilitychange", visible);
}

export function stopAccessSync() {
  if (!synchronizer) return;
  clearInterval(synchronizer.timer);
  synchronizer.window.removeEventListener("focus", refreshAccess);
  synchronizer.document?.removeEventListener?.("visibilitychange", synchronizer.visible);
  synchronizer = undefined;
}

export async function initAccess() {
  const result = await refreshAccess();
  startAccessSync();
  return result;
}

export function onAccessChange(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
