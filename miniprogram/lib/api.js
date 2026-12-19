/* global wx */
const { apiOrigin } = require("../config");
const origin = /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(apiOrigin) ? apiOrigin : "";
const authKey = "xichuang.native.session";
const scopeKey = origin + "/api/mini";
const connected = Boolean(origin);

function token() {
  const state = wx.getStorageSync(authKey);
  return state?.scope === scopeKey && state.expiresAt > Date.now() ? state.token : "";
}

function clearSession(expected) {
  const state = wx.getStorageSync(authKey);
  if (expected === undefined || state?.token === expected) wx.removeStorageSync(authKey);
}

function headers(value, type) {
  return {
    "X-Xichuang-Client": "miniprogram",
    ...(type ? { "Content-Type": type } : {}),
    ...(value ? { Authorization: "Bearer " + value } : {})
  };
}

function failure(response, fallback, active) {
  if (response.statusCode === 401 && active) clearSession(active);
  const error = new Error(response.data?.error || fallback + "（" + response.statusCode + "）");
  error.status = response.statusCode;
  return error;
}

function request(path, { method = "GET", data, type = "application/json" } = {}) {
  if (!connected) return Promise.reject(new Error("当前为示例模式，未连接同步服务。"));
  const active = token();
  return new Promise((resolve, reject) => wx.request({
    url: scopeKey + path, method, data, timeout: type.startsWith("multipart") ? 90000 : 15000,
    header: headers(active, type),
    success(response) {
      if (active !== token()) return reject(new Error("账号已变化，请重新打开页面。"));
      if (response.statusCode >= 200 && response.statusCode < 300 && response.data &&
          typeof response.data === "object") return resolve(response.data);
      reject(failure(response, "请求失败", active));
    },
    fail() { reject(new Error("连接失败，请检查网络和小程序合法域名配置。")); }
  }));
}

async function login(email, password) {
  const state = await request("/login", { method: "POST", data: { email, password } });
  if (!/^[\w-]{43}$/.test(state.token) || !(state.expiresAt > Date.now())) {
    throw new Error("服务未返回有效登录状态。");
  }
  wx.setStorageSync(authKey, { ...state, scope: scopeKey });
}

async function logout() {
  const active = token();
  try { if (active) await request("/logout", { method: "POST", data: {} }); }
  finally { clearSession(active || undefined); }
}

function photo(path) {
  if (!/^\/api\/photos\/[\w-]+(?:\?variant=thumb)?$/.test(path)) {
    return Promise.reject(new Error("照片地址无效。"));
  }
  const active = token();
  return new Promise((resolve, reject) => wx.downloadFile({
    url: scopeKey + path.slice(4),
    header: headers(active),
    success(response) {
      if (token() !== active) return reject(new Error("账号已变化，请重新打开页面。"));
      if (response.statusCode === 200 && response.tempFilePath) {
        return resolve(response.tempFilePath);
      }
      reject(failure(response, "照片加载失败", active));
    },
    fail() { reject(new Error("照片下载失败。")); }
  }));
}
module.exports = { connected, token, login, logout, request, photo };
