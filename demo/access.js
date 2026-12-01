const listeners = new Set();
let pending;
let state = Object.freeze({
  ready: false, authenticated: false, user: null, canWrite: false, canAdmin: false,
  offline: !globalThis.location || globalThis.location.protocol === "file:" ||
    globalThis.document?.documentElement.dataset.offline === "true",
  error: ""
});

export function accessState() { return state; }
export function canWrite() { return state.ready && state.canWrite && !state.error; }

export function requireWrite() {
  if (canWrite()) return;
  const message = state.offline ? "离线版仅供浏览，请到在线网站登录后修改。" :
    "当前没有修改权限。只有 longlong、jingjing 和管理员可以修改。";
  throw new Error(message);
}

function applyAccess(value) {
  const changed = JSON.stringify(state) !== JSON.stringify(value);
  state = Object.freeze(value);
  if (globalThis.document) document.documentElement.dataset.auth = state.canAdmin ? "admin" :
    state.canWrite ? "member" : "guest";
  const entry = globalThis.document?.querySelector("#account-entry");
  if (entry) entry.textContent = state.canAdmin ? "管理员 · 账户" :
    state.canWrite ? state.user.slot + " · 账户" : state.authenticated ? "游客 · 账户" : "游客 · 登录";
  if (!changed) return;
  listeners.forEach(callback => callback(state));
  globalThis.window?.dispatchEvent(new CustomEvent("access:changed", { detail: state }));
}

function denyAccess(status) {
  if (!state.canWrite && !state.canAdmin) return;
  applyAccess({ ...state, canWrite: false, canAdmin: false,
    authenticated: status === 401 ? false : state.authenticated,
    user: status === 401 ? null : state.user, error: "权限已失效，请重新检查账户。" });
}

export async function apiFetch(path, options = {}) {
  if (!path.startsWith("/api/") || path.includes("\\")) throw new Error("无效的服务地址。");
  if (state.offline) throw new Error("离线版仅供浏览，请使用在线网站。");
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
    if (response.status === 401 || response.status === 403) denyAccess(response.status);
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
  return { ready: true, authenticated, user, canWrite: value.canWrite === true && (member || admin),
    canAdmin: value.canAdmin === true && admin, offline: false, error: "" };
}

async function loadSession() {
  if (state.offline) {
    applyAccess({ ...state, ready: true });
    return state;
  }
  try {
    let value = await apiFetch("/api/session");
    if (value.canClaimAdmin === true) {
      await apiFetch("/api/session/claim-admin", { method: "POST", body: "{}" });
      value = await apiFetch("/api/session");
    }
    applyAccess(normalizeSession(value));
  } catch {
    applyAccess({ ready: true, authenticated: false, user: null, canWrite: false,
      canAdmin: false, offline: false, error: "账户服务暂不可用，当前仅可浏览。" });
  }
  return state;
}

export function refreshAccess() {
  if (!pending) pending = loadSession().finally(() => { pending = undefined; });
  return pending;
}

export function initAccess() { return refreshAccess(); }

export function onAccessChange(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
