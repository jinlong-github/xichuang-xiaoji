/* global Page, wx */
const api = require("../../lib/api");
const notes = require("../../lib/notes");
const { busy, confirm, toast, back } = require("../../lib/ui");

Page({
  data: { note: null, photos: [], canEdit: false, canDelete: false, photoError: false },
  onLoad(query) { this.id = query.id; },
  onShow() { this.load(); },
  onUnload() { this.closed = true; },
  async load() {
    await busy(this, async () => {
      this.setData({ note: null, photos: [], canEdit: false, canDelete: false, photoError: false });
      let note = notes.get(this.id);
      if (!note && api.token()) {
        await notes.list();
        note = notes.get(this.id);
      }
      if (!note) throw Error("找不到这篇小记，可能已被删除或无权查看。");
      const permission = api.token() ? (await api.request("/session")).permissions : {};
      const canPublish = !note.published || permission.notesPublish;
      this.note = note;
      this.setData({
        note: { ...note, body: notes.displayBody(note.body), source: "" },
        canEdit: Boolean(permission.notesEdit && canPublish),
        canDelete: Boolean(permission.notesDelete && canPublish &&
          (!note.assets.length || permission.photosManage))
      });
      await this.loadPhotos(note);
    });
  },
  async loadPhotos(note) {
    for (const [index, asset] of note.assets.entries()) {
      try {
        const src = asset.local || await api.photo(asset.thumbnail || asset.url);
        if (this.closed) return;
        this.setData({ photos: [...this.data.photos, { src, index }] });
      } catch {
        if (!this.closed) this.setData({ photoError: true });
      }
    }
  },
  async preview(event) {
    const asset = this.note?.assets[event.currentTarget.dataset.index];
    try {
      const url = asset.local || await api.photo(asset.url);
      if (!this.closed) wx.previewImage({ urls: [url], current: url });
    } catch (error) { toast(error.message); }
  },
  edit() { wx.navigateTo({ url: "/pages/editor/index?id=" + encodeURIComponent(this.id) }); },
  async remove() {
    if (!await confirm("删除后将同步到网站，无法在小程序中恢复。确定删除？")) return;
    await busy(this, async () => {
      await notes.remove(this.note);
      notes.reset(api.token());
      toast("已删除");
      back();
    });
  }
});
