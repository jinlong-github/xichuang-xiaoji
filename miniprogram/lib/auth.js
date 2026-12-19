/* global wx */
const api = require("./transport");
let access;
api.onReset(() => { access = null; });

function code() {
  return new Promise((resolve, reject) => wx.login({
    timeout: 10000,
    success: result => result.code ? resolve(result.code) : reject(Error("微信登录失败。")),
    fail: () => reject(Error("微信登录暂不可用，请重试。"))
  }));
}
async function accept(result) {
  if (!/^[\w-]{43}$/.test(result.token) || !(result.expiresAt > Date.now())) {
    throw Error("登录状态无效。");
  }
  api.store(result);
  const value = await api.request("/session");
  api.store({ ...result, subject: value.user.id });
  access = value;
  return value;
}
async function login() {
  const result = await api.request("/wechat/login", {
    method: "POST", data: { code: await code() }, anonymous: true
  });
  return result.bindingRequired ? result : accept(result);
}
async function bind(ticket, email, password) {
  return accept(await api.request("/wechat/bind", {
    method: "POST", data: { ticket, email, password }, anonymous: true
  }));
}
async function refresh() {
  if (!api.token()) return null;
  access = await api.request("/session");
  return access;
}
async function logout() {
  try { if (api.token()) await api.request("/logout", { method: "POST", data: {} }); }
  finally { api.invalidate(); }
}
module.exports = { login, bind, refresh, logout, current: () => access };
