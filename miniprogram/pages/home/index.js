/* global Page, wx */
const api = require("../../lib/transport");
const notes = require("../../lib/notes");
const feed = require("../../lib/feed");
const ui = require("../../lib/page");
const { elapsed, dashboard, startLabel } = require("../../lib/web-present");

Page({
  data: { rows: [], covers: [], recent: [], months: [], query: "", connected: api.connected,
    busy: false, more: false, axisOpen: false, activeQuery: "", clock: elapsed(), startLabel },
  onShow() {
    this.tick();
    clearInterval(this.clockTimer);
    this.clockTimer = setInterval(() => this.tick(), 1000);
    if (this.scope !== api.token() || !this.data.rows.length ||
        this.loadedVersion !== notes.changed()) return this.reload();
  },
  onHide() { clearInterval(this.clockTimer); this.generation++; this.setData({ busy: false }); },
  onUnload() { clearInterval(this.clockTimer); },
  tick() { this.setData({ clock: elapsed() }); },
  reload() { return feed.load(this, true); },
  async onPullDownRefresh() {
    try { await this.reload(); } finally { wx.stopPullDownRefresh(); }
  },
  onReachBottom() { if (this.data.axisOpen && this.data.more) return this.more(); },
  more() { return feed.load(this); },
  query(event) { this.setData({ query: event.detail.value }); },
  search() {
    this.setData({ activeQuery: this.data.query.trim() });
    return this.reload();
  },
  clear() { this.setData({ query: "", activeQuery: "" }); return this.reload(); },
  renderRows: dashboard,
  top() {
    this.setData({ axisOpen: false });
    wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    return this.clear();
  },
  axis() {
    this.setData({ axisOpen: true }, () => {
      wx.pageScrollTo({ selector: "#memory-timeline", duration: 250 });
    });
  },
  stories() {
    if (this.data.locked && !this.data.rows.length) return ui.account();
    wx.pageScrollTo({ selector: "#home-dashboard", duration: 250 });
  },
  album() { wx.switchTab({ url: "/pages/album/index" }); },
  open(event) { ui.open(event.detail.id); },
  compose() { ui.compose(); },
  account: ui.account
});
