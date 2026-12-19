/* global Page, wx */
const api = require("../../lib/transport");
const notes = require("../../lib/notes");
const feed = require("../../lib/feed");
const { image } = require("../../lib/media");
const ui = require("../../lib/page");

Page({
  data: { rows: [], tiles: [], query: "", connected: api.connected, busy: false },
  onShow() {
    if (this.scope !== api.token() || !this.data.rows.length ||
        this.loadedVersion !== notes.changed()) this.load(true);
  },
  onHide() { this.generation++; this.setData({ busy: false }); },
  reload() { return this.load(true); },
  async onPullDownRefresh() {
    try { await this.reload(); } finally { wx.stopPullDownRefresh(); }
  },
  onReachBottom() { if (this.data.more) this.load(false); },
  more() { return this.load(false); },
  async load(reset) {
    if (reset) this.setData({ tiles: [] });
    await feed.load(this, reset);
    const generation = this.generation;
    const tiles = this.data.rows.flatMap(note => note.assets.map((asset, index) => ({
      key: note.id + asset.id, noteId: note.id, index, asset,
      title: note.title, date: note.date, src: "", failed: false
    })));
    this.setData({ tiles });
    await Promise.all(tiles.map(async (tile, index) => {
      try {
        const src = await image(tile.asset);
        if (generation === this.generation) this.setData({ ["tiles[" + index + "].src"]: src });
      } catch {
        if (generation === this.generation) this.setData({ ["tiles[" + index + "].failed"]: true });
      }
    }));
  },
  open(event) {
    const tile = this.data.tiles[event.currentTarget.dataset.index];
    wx.navigateTo({ url: "/pages/detail/index?id=" + encodeURIComponent(tile.noteId) +
      "&photo=" + tile.index });
  },
  account: ui.account
});
