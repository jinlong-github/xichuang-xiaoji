/* global wx */
function message(error) { return error?.message || "操作失败，请稍后重试。"; }

async function busy(page, action) {
  if (page.data.busy) return;
  page.setData({ busy: true, error: "" });
  try { return await action(); }
  catch (error) { page.setData({ error: message(error) }); }
  finally { page.setData({ busy: false }); }
}

function confirm(content) {
  return new Promise(resolve => wx.showModal({
    title: "请确认", content,
    success: result => resolve(result.confirm), fail: () => resolve(false)
  }));
}

function toast(title) { wx.showToast({ title, icon: "none" }); }
function back() { wx.navigateBack({ fail: () => wx.switchTab({ url: "/pages/home/index" }) }); }
module.exports = { busy, confirm, toast, back };
