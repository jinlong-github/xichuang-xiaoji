/* global Page, wx */
const api = require("../../lib/transport");
const notes = require("../../lib/notes");
const media = require("../../lib/media");
const { startingPhoto } = require("../../lib/gallery");
const ui = require("../../lib/page");

Page({
  data: { photos: [], current: 0, title: "", busy: false, error: "" },
  onLoad(query) {
    this.id = query.id;
    this.initial = query.photo;
    this.fromStory = query.fromStory === "1";
    this.files = new Set();
    this.pending = new Set();
    return this.reload();
  },
  onShow() {
    if (this.scope === api.token()) return;
    this.onUnload();
    this.closed = false;
    this.setData({ photos: [], title: "", busy: false, error: "登录状态已变化，请返回重试。" });
  },
  onUnload() {
    this.closed = true;
    for (const file of this.files) media.remove(file);
    this.files.clear();
  },
  reload() {
    return ui.busy(this, async () => {
      this.scope = api.token();
      const note = await notes.get(this.id);
      if (this.closed || this.scope !== api.token()) return;
      this.assets = note.assets;
      if (!this.assets.length) throw Error("这篇小记已经没有照片。");
      const current = startingPhoto(this.assets, this.initial);
      this.setData({ photos: this.assets.map(asset => ({ id: asset.id, src: "", failed: false })),
        current, title: note.title });
      return this.loadPhoto(current);
    });
  },
  async loadPhoto(index) {
    const asset = this.assets?.[index];
    if (this.closed || !asset || this.pending.has(index) || this.data.photos[index]?.src) return;
    if (this.scope !== api.token()) return;
    this.pending.add(index);
    this.setData({ ["photos[" + index + "].failed"]: false });
    try {
      const src = asset.local || await api.download(asset.url);
      if (this.closed || this.scope !== api.token()) {
        if (!asset.local) media.remove(src);
        return;
      }
      if (!asset.local) this.files.add(src);
      this.setData({ ["photos[" + index + "].src"]: src });
    } catch {
      if (!this.closed) this.setData({ ["photos[" + index + "].failed"]: true });
    } finally { this.pending.delete(index); }
  },
  swipe(event) {
    const current = event.detail.current;
    this.setData({ current });
    return this.loadPhoto(current);
  },
  retry(event) { return this.loadPhoto(event.currentTarget.dataset.index); },
  story() {
    if (this.fromStory) wx.navigateBack();
    else ui.open(this.id);
  },
  zoom() {
    const url = this.data.photos[this.data.current]?.src;
    if (url && this.scope === api.token()) wx.previewImage({ urls: [url], current: url });
  }
});
