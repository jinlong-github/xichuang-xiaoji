/* global Page, wx */
const api = require("../../lib/transport");
const notes = require("../../lib/notes");
const feed = require("../../lib/feed");
const ui = require("../../lib/page");

Page({
  data: { rows: [], portraits: [], query: "", activeQuery: "", count: 0,
    connected: api.connected, busy: false },
  onShow() {
    if (this.scope !== api.token() || this.loadedVersion !== notes.changed() ||
        !this.data.rows.length) return this.reload();
  },
  onHide() { this.generation++; this.setData({ busy: false }); },
  reload() { return feed.load(this, true); },
  async onPullDownRefresh() {
    try { await this.reload(); } finally { wx.stopPullDownRefresh(); }
  },
  onReachBottom() { if (this.data.more) return this.more(); },
  more() { return feed.load(this); },
  renderRows(rows) {
    const portraits = rows.filter(note => note.assets.length);
    return { portraits, count: portraits.reduce((total,note) => total + note.assets.length, 0) };
  },
  query(event) { this.setData({ query: event.detail.value }); },
  search() {
    this.setData({ activeQuery: this.data.query.trim() });
    return this.reload();
  },
  clear() { this.setData({ query: "", activeQuery: "" }); return this.reload(); },
  home() { wx.switchTab({ url: "/pages/home/index" }); },
  open(event) { ui.photo(event.detail.id, event.detail.photoId); },
  story(event) { ui.open(event.detail.id); },
  account: ui.account
});
