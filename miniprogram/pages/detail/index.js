/* global Page, wx */
const api = require("../../lib/transport");
const auth = require("../../lib/auth");
const notes = require("../../lib/notes");
const { image } = require("../../lib/media");
const ui = require("../../lib/page");

Page({
  data: { note: null, photos: [], current: 0, canEdit: false, canDelete: false },
  onLoad(query) { this.id = query.id; this.initial = Number(query.photo) || 0; },
  onShow() { this.closed = false; this.reload(); },
  onHide() { this.closed = true; this.generation++; this.setData({ busy: false }); },
  onUnload() { this.closed = true; this.generation++; },
  async onPullDownRefresh() {
    try { await this.reload(); } finally { wx.stopPullDownRefresh(); }
  },
  async reload() {
    const generation = this.generation = (this.generation || 0) + 1;
    this.setData({ note: null, photos: [], canEdit: false, canDelete: false });
    await ui.busy(this, async () => {
      const access = api.connected ? await auth.refresh() : null;
      const note = await notes.get(this.id);
      if (generation !== this.generation) return;
      const permissions = access?.permissions || {};
      const publish = !note.published || permissions.notesPublish;
      this.note = note;
      this.setData({ note: { ...note, source: "", body: note.fields ? "" :
        note.body.replace(/!\[[^\]]*\]\([^)]*\)/g, "").trim() },
      photos: note.assets.map(asset => ({ id: asset.id, src: "", failed: false })),
      current: Math.min(this.initial, Math.max(0, note.assets.length - 1)),
      canEdit: Boolean(permissions.notesEdit && publish),
      canDelete: Boolean(permissions.notesDelete && publish &&
        (!note.assets.length || permissions.photosManage)) });
      await Promise.all(note.assets.map((asset, index) =>
        this.loadPhoto(asset, index, generation)));
    });
  },
  async loadPhoto(asset, index, generation) {
    try {
      const src = await image(asset);
      if (generation === this.generation) this.setData({
        ["photos[" + index + "].src"]: src, ["photos[" + index + "].failed"]: false
      });
    } catch {
      if (generation === this.generation) this.setData({ ["photos[" + index + "].failed"]: true });
    }
  },
  swipe(event) { this.setData({ current: event.detail.current }); },
  async preview(event) {
    const index = Number(event.currentTarget.dataset.index);
    try {
      const url = await image(this.note.assets[index], true);
      if (!this.closed) wx.previewImage({ urls: [url], current: url });
    } catch (error) { ui.toast(error.message); }
  },
  edit() { ui.compose(this.id); },
  async remove() {
    if (!await ui.confirm("这会删除两端的小记及配图，不能从小程序恢复。", "删除这篇小记？")) return;
    await ui.busy(this, async () => {
      await notes.remove(this.note);
      ui.toast("已删除");
      wx.navigateBack({ fail: () => wx.switchTab({ url: "/pages/home/index" }) });
    });
  }
});
