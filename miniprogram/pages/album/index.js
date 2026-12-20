/* global Page, wx */
const api = require("../../lib/transport");
const notes = require("../../lib/notes");
const feed = require("../../lib/feed");
const { image } = require("../../lib/media");
const { sections } = require("../../lib/gallery");
const ui = require("../../lib/page");

Page({
  data: { rows: [], groups: [], count: 0, query: "", connected: api.connected, busy: false },
  onShow() {
    if (this.scope !== api.token() || this.loadedVersion !== notes.changed() ||
        !this.data.rows.length) return this.load(true);
    return this.fill();
  },
  onHide() { this.generation++; this.setData({ busy: false }); },
  reload() { return this.load(true); },
  async onPullDownRefresh() {
    try { await this.reload(); } finally { wx.stopPullDownRefresh(); }
  },
  onReachBottom() { if (this.data.more) return this.load(false); },
  more() { return this.load(false); },
  renderRows: sections,
  async load(reset) {
    const current = this.generation || 0;
    if (this.data.busy && !reset) return;
    await feed.load(this, reset);
    if (this.generation === current + (reset ? 1 : 0)) await this.fill();
  },
  fill() {
    const generation = this.generation;
    return Promise.all(this.data.groups.flatMap((group, g) =>
      group.items.map((tile, i) => this.thumbnail(tile, g, i, generation))));
  },
  async thumbnail(tile, g, i, generation) {
    if (tile.src || tile.failed) return;
    const prefix = "groups[" + g + "].items[" + i + "]";
    try {
      const src = await image(tile.asset);
      if (generation === this.generation) this.setData({ [prefix + ".src"]: src });
    } catch {
      if (generation === this.generation) this.setData({ [prefix + ".failed"]: true });
    }
  },
  open(event) {
    const { note, photo } = event.currentTarget.dataset;
    ui.photo(note, photo);
  },
  account: ui.account
});
