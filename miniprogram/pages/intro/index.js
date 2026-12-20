/* global Page, wx */
const { frame, words, stillDuration, fullDuration } = require("../../lib/intro");
const home = "/pages/home/index";

function topOffset() {
  try {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync?.();
    const status = info?.statusBarHeight || 24;
    const capsule = wx.getMenuButtonBoundingClientRect?.();
    return capsule?.height > 0 && capsule.top >= status ?
      Math.max(status, Math.round(capsule.top + (capsule.height - 44) / 2)) : status + 8;
  } catch { return 32; }
}

Page({
  data: { ...words("portal"), media: false, top: 32, navigationError: false },
  onLoad(query = {}) {
    this.setData({ top: topOffset() });
    if (query.motion === "off") this.still();
  },
  onReady() {
    if (!wx.createSelectorQuery || this.leaving) return;
    const query = wx.createSelectorQuery();
    query.select(".motion-signal").boundingClientRect(rect => {
      if (rect?.width >= 1) this.still();
    });
    query.exec();
  },
  onShow() {
    this.visible = true;
    if (this.started) {
      if (!this.leaving) this.enter();
      return;
    }
    this.started = true;
    this.since = Date.now();
    this.deadline = this.since + fullDuration;
    this.tick();
  },
  onHide() { this.visible = false; this.cancel(); },
  onUnload() { this.visible = false; this.closed = true; this.cancel(); },
  cancel() { clearTimeout(this.timer); this.timer = undefined; },
  tick() {
    this.cancel();
    if (!this.visible || this.closed || this.leaving) return;
    const time = Date.now();
    const elapsed = Math.max(0, time - this.since);
    const now = this.staticScene ?
      { phase: "still", wait: stillDuration - elapsed } : frame(elapsed);
    const wait = Math.min(now.wait, this.deadline - time);
    if (now.phase === "done" || wait <= 0) return this.enter();
    this.setData(words(now.phase));
    this.timer = setTimeout(() => this.tick(), wait);
  },
  still() {
    if (this.closed || this.leaving || this.staticScene) return;
    this.staticScene = true;
    this.since = Date.now();
    this.setData(words("still"));
    this.tick();
  },
  imageReady() { if (!this.closed && !this.leaving) this.setData({ media: true }); },
  imageError() {
    if (this.closed || this.leaving) return;
    this.setData({ media: false });
    this.still();
  },
  enter() {
    if (this.closed || this.leaving) return;
    this.leaving = true;
    this.cancel();
    this.setData({ navigationError: false });
    wx.switchTab({ url: home, fail: () => this.restoreRoute() });
  },
  restoreRoute() {
    if (this.closed || !this.visible) { this.leaving = false; return; }
    wx.reLaunch({ url: home, fail: () => {
      if (this.closed) return;
      this.leaving = false;
      this.setData({ ...words("still"), navigationError: true });
    } });
  }
});
