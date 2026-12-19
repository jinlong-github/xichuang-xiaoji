/* global wx */
const config = require("../config");
const origin = config.apiOrigin;
if (origin && !/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(origin)) {
  throw Error("apiOrigin 必须是 HTTPS 来源，不带路径或末尾斜杠。");
}
const base = origin + "/api/mini";
const key = "xichuang.v2.auth." + origin;
let epoch = 0;
const listeners = new Set();

function state() {
  const value = wx.getStorageSync(key);
  return value?.expiresAt > Date.now() ? value : null;
}
function token() { return state()?.token || ""; }
function scope() { return state()?.subject || ""; }
function invalidate() {
  epoch++;
  wx.removeStorageSync(key);
  for (const callback of listeners) callback();
}
function store(value) {
  invalidate();
  wx.setStorageSync(key, value);
}
function headers(active, type = "application/json") {
  return { "X-Xichuang-Client": "miniprogram", ...(type ? { "Content-Type": type } : {}),
    ...(active ? { Authorization: "Bearer " + active } : {}) };
}
function problem(response) {
  const status = response.statusCode;
  if (status === 401) invalidate();
  return Object.assign(new Error(response.data?.error || "服务返回异常，请稍后重试。"), { status });
}

function request(path, options = {}) {
  if (!origin) return Promise.reject(Error("示例模式未连接服务器。"));
  const active = token(), generation = epoch;
  return new Promise((resolve, reject) => wx.request({
    url: base + path, timeout: 20000, method: options.method || "GET",
    data: options.data, header: headers(options.anonymous ? "" : active),
    success(response) {
      if (epoch !== generation) return reject(Error("账号已变化，请重新操作。"));
      if (response.statusCode >= 200 && response.statusCode < 300 &&
          response.data && typeof response.data === "object") return resolve(response.data);
      reject(problem(response));
    },
    fail() { reject(Error("网络未连接，内容没有丢失。请稍后重试。")); }
  }));
}

function download(path) {
  if (!/^\/api\/photos\/[\w-]+(?:\?variant=thumb)?$/.test(path)) {
    return Promise.reject(Error("图片地址无效。"));
  }
  const generation = epoch;
  return new Promise((resolve, reject) => wx.downloadFile({
    url: base + path.slice(4), header: headers(token(), null), timeout: 30000,
    success(response) {
      if (generation !== epoch || response.statusCode !== 200) {
        if (response.tempFilePath) wx.getFileSystemManager().unlink({
          filePath: response.tempFilePath, fail() {}
        });
        return reject(generation !== epoch ? Error("账号已变化。") : problem(response));
      }
      resolve(response.tempFilePath);
    },
    fail() { reject(Error("图片加载失败，点按重试。")); }
  }));
}

function upload(filePath, data, progress) {
  const generation = epoch;
  return new Promise((resolve, reject) => {
    const task = wx.uploadFile({
      url: base + "/uploads", filePath, name: "file", formData: data,
      header: headers(token(), null), timeout: 90000,
      success(response) {
        if (generation !== epoch) return reject(Error("账号已变化，请重新操作。"));
        try { response.data = JSON.parse(response.data); } catch { response.data = null; }
        if (response.statusCode === 201 && response.data?.upload) resolve(response.data.upload);
        else reject(problem(response));
      },
      fail() { reject(Error("照片上传中断，已上传的照片会保留，可继续重试。")); }
    });
    if (progress) task.onProgressUpdate(progress);
  });
}
module.exports = { connected: Boolean(origin), origin, request, download, upload,
  token, scope, state, store, invalidate, onReset: callback => listeners.add(callback) };
