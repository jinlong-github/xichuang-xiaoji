/* global wx */
const api = require("./transport");
const media = require("./media");
const prefix = "xichuang.v2.draft." + api.origin + ".";

function key(id = "new") {
  const subject = api.connected ? api.scope() : "demo";
  if (!subject) throw Error("请先登录。");
  return prefix + subject + "." + id;
}
function read(id) {
  const draft = wx.getStorageSync(key(id));
  return draft && typeof draft === "object" ? draft : null;
}
function save(id, draft) {
  wx.setStorageSync(key(id), { ...draft, savedAt: Date.now() });
}
function clear(id) {
  const draft = read(id);
  for (const photo of draft?.photos || []) if (photo.local) media.remove(photo.local);
  wx.removeStorageSync(key(id));
}
function clearAccount() {
  const subject = api.scope();
  if (!subject) return;
  const accountPrefix = prefix + subject + ".";
  for (const entry of wx.getStorageInfoSync().keys) {
    if (!entry.startsWith(accountPrefix)) continue;
    const draft = wx.getStorageSync(entry);
    for (const photo of draft?.photos || []) if (photo.local) media.remove(photo.local);
    wx.removeStorageSync(entry);
  }
}
module.exports = { read, save, clear, clearAccount };
