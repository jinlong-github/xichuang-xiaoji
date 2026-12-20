/* global wx */
const api = require("./transport");

async function busy(page, action) {
  if (page.data.busy) return;
  page.setData({ busy: true, error: "" });
  try { return await action(); }
  catch (error) { if (!page.closed) page.setData({ error: error.message || "操作失败，请重试。" }); }
  finally { if (!page.closed) page.setData({ busy: false }); }
}
function confirm(content, title = "请确认") {
  return new Promise(resolve => wx.showModal({
    title, content, success: result => resolve(result.confirm), fail: () => resolve(false)
  }));
}
function account() { wx.switchTab({ url: "/pages/account/index" }); }
function open(id) { wx.navigateTo({ url: "/pages/detail/index?id=" + encodeURIComponent(id) }); }
function photo(id, assetId, fromStory = false) {
  if (!id || !assetId) return;
  wx.navigateTo({ url: "/pages/photo/index?id=" + encodeURIComponent(id) +
    "&photo=" + encodeURIComponent(assetId) + (fromStory ? "&fromStory=1" : "") });
}
function compose(id) {
  if (api.connected && !api.token()) return account();
  wx.navigateTo({ url: "/pages/editor/index" + (id ? "?id=" + encodeURIComponent(id) : "") });
}
function toast(title) { wx.showToast({ title, icon: "none" }); }
module.exports = { busy, confirm, account, open, photo, compose, toast };
