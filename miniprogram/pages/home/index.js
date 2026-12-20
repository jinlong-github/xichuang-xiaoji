/* global Page, wx */
const api = require("../../lib/transport");
const notes = require("../../lib/notes");
const feed = require("../../lib/feed");
const ui = require("../../lib/page");

Page({
  data: { rows: [], featured: null, recent: [], query: "", connected: api.connected,
    busy: false, more: false, searching: false, activeQuery: "" },
  onShow() {
    if (this.scope !== api.token() || !this.data.rows.length ||
        this.loadedVersion !== notes.changed()) return this.reload();
  },
  onHide() { this.generation++; this.setData({ busy: false }); },
  reload() { return feed.load(this, true); },
  async onPullDownRefresh() {
    try { await this.reload(); } finally { wx.stopPullDownRefresh(); }
  },
  onReachBottom() { if (this.data.more) feed.load(this); },
  more() { return feed.load(this); },
  query(event) { this.setData({ query: event.detail.value }); },
  toggleSearch() {
    if (this.data.searching) return this.clear();
    this.setData({ searching: true });
  },
  search() {
    this.setData({ activeQuery: this.data.query.trim() });
    return this.reload();
  },
  clear() { this.setData({ query: "", activeQuery: "", searching: false }); return this.reload(); },
  renderRows(rows) {
    const featured = this.data.activeQuery ? null : rows.find(row => row.assets?.length) || null;
    return { featured, recent: featured ? rows.filter(row => row.id !== featured.id) : rows };
  },
  open(event) { ui.open(event.detail.id); },
  compose() { ui.compose(); },
  account: ui.account
});
