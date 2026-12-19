/* global Page, wx */
const api = require("../../lib/transport");
const notes = require("../../lib/notes");
const feed = require("../../lib/feed");
const ui = require("../../lib/page");

Page({
  data: { rows: [], query: "", connected: api.connected, busy: false, more: false },
  onShow() {
    if (this.scope !== api.token() || !this.data.rows.length ||
        this.loadedVersion !== notes.changed()) feed.load(this, true);
  },
  onHide() { this.generation++; this.setData({ busy: false }); },
  reload() { return feed.load(this, true); },
  async onPullDownRefresh() {
    try { await this.reload(); } finally { wx.stopPullDownRefresh(); }
  },
  onReachBottom() { if (this.data.more) feed.load(this); },
  more() { return feed.load(this); },
  query(event) { this.setData({ query: event.detail.value }); },
  search() { return this.reload(); },
  clear() { this.setData({ query: "" }); return this.reload(); },
  open(event) { ui.open(event.detail.id); },
  compose() { ui.compose(); },
  account: ui.account
});
