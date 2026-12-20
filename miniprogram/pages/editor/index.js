/* global Page, wx */
const api = require("../../lib/transport");
const auth = require("../../lib/auth");
const notes = require("../../lib/notes");
const drafts = require("../../lib/drafts");
const model = require("../../lib/editor-model");
const { pick } = require("../../lib/pick-photo");
const { save } = require("../../lib/save-note");
const media = require("../../lib/media");
const ui = require("../../lib/page");

Page({
  data: { fields: null, photos: [], permissions: {}, draftStatus: "", progress: "", ready: false,
    connected: api.connected, conflict: false, busy: false, moreFields: false,
    selectedPhoto: -1, keyboardOpen: false },
  onLoad(query) {
    this.draftId = query.id || "new";
    ui.busy(this, async () => {
      const access = api.connected ? await auth.refresh() : null;
      if (api.connected && !access) throw Error("请先登录后再写小记。");
      this.subject = api.scope();
      const original = query.id ? await notes.get(query.id) : null;
      const permission = access?.permissions || {};
      if (api.connected && !(original ? permission.notesEdit : permission.notesCreate)) {
        throw Error("当前账号没有编辑权限。");
      }
      this.original = original;
      const saved = drafts.read(this.draftId);
      const restore = saved && await ui.confirm("要恢复本机上次未发布的内容吗？", "找到一份草稿");
      const fields = restore ? { ...saved.fields, originalTitle: original?.title || "" } :
        model.initial(original);
      const photos = restore ? saved.photos : (original?.assets || []).map(asset => ({
        ...asset, key: asset.id
      }));
      this.setData({ fields, photos, permissions: permission, ready: true,
        conflict: Boolean(restore && original && fields.revision !== original.revision),
        draftStatus: restore ? "已恢复本机草稿" : "未发布内容仅保存在本机" });
      if (!restore && saved) drafts.clear(this.draftId);
      await this.previews();
    });
  },
  onHide() {
    this.dismissKeyboard();
    if (this.data.ready && !this.finished) this.stash();
  },
  onUnload() { this.closed = true; if (this.data.ready && !this.finished) this.stash(); },
  stash() {
    if (api.connected && api.scope() !== this.subject) return;
    try {
      drafts.save(this.draftId, { fields: this.data.fields, photos: this.data.photos });
      this.setData({ draftStatus: "草稿已保存在本机" });
    } catch { this.setData({ draftStatus: "本机草稿未能保存，请勿关闭此页" }); }
  },
  async previews() {
    await Promise.all(this.data.photos.map(async (photo, index) => {
      if (photo.local) return;
      try {
        const src = await media.image(photo);
        if (!this.closed) this.setData({ ["photos[" + index + "].src"]: src });
      } catch {}
    }));
  },
  toggleMore() { this.setData({ moreFields: !this.data.moreFields }); },
  field(event) {
    const name = event.currentTarget.dataset.field;
    if (!["title", "date", "time", "place", "mine", "yours", "body", "tags"].includes(name)) return;
    this.setData({ ["fields." + name]: event.detail.value });
    this.stash();
  },
  published(event) {
    this.setData({ "fields.published": event.detail.value });
    this.stash();
  },
  canManagePhotos() { return !api.connected || Boolean(this.data.permissions.photosManage); },
  selectPhoto(event) {
    const index = Number(event.currentTarget.dataset.index);
    if (!this.data.busy && this.canManagePhotos() && this.data.photos[index]) {
      this.setData({ selectedPhoto: index });
    }
  },
  keyboard(event) { this.setData({ keyboardOpen: event.detail.height > 0 }); },
  dismissKeyboard() { this.setData({ keyboardOpen: false }); },
  choose() {
    if (!this.canManagePhotos()) return;
    return ui.busy(this, async () => {
      const count = 8 - this.data.photos.length;
      if (count <= 0) throw Error("每篇最多放 8 张照片。");
      const photos = await pick(count, this.data.fields.path);
      this.setData({ photos: [...this.data.photos, ...photos] });
      this.stash();
    });
  },
  removePhoto() {
    const index = this.data.selectedPhoto;
    const photo = this.data.photos[index];
    if (!photo || !this.canManagePhotos()) return;
    return ui.busy(this, async () => {
      if (!await ui.confirm("保存后，这张照片会从小记中移除。", "移除配图？")) return;
      const photos = this.data.photos.filter((_, i) => i !== index);
      this.setData({ photos, selectedPhoto: Math.min(index, photos.length - 1) });
      this.stash();
      if (photo.local) media.remove(photo.local);
      if (photo.upload) {
        api.request("/uploads/" + photo.upload.id, { method: "DELETE" }).catch(() => {});
      }
    });
  },
  movePhoto() {
    const index = this.data.selectedPhoto;
    if (this.data.busy || !this.canManagePhotos() || index < 1 || !this.data.photos[index]) return;
    const photos = [...this.data.photos];
    [photos[index - 1], photos[index]] = [photos[index], photos[index - 1]];
    this.setData({ photos, selectedPhoto: index - 1 });
    this.stash();
  },
  async submit() {
    if (!api.connected) return ui.toast("示例草稿仅保存在本机，连接服务器后才能发布。");
    await ui.busy(this, async () => {
      if (this.subject !== api.scope()) throw Error("账号已变化，请重新打开编辑页。");
      if (this.data.conflict) throw Error("原小记已更新，请保留草稿并从详情重新编辑。");
      const note = await save(this.data.fields, this.data.photos,
        progress => this.setData({ progress }),
        photos => { this.setData({ photos }); this.stash(); });
      drafts.clear(this.draftId);
      this.finished = true;
      ui.toast("小记已保存");
      wx.redirectTo({ url: "/pages/detail/index?id=" + encodeURIComponent(note.id) });
    });
  },
  async discard() {
    if (!await ui.confirm("清除此页本机草稿？已发布的小记不会受影响。")) return;
    const photos = this.data.photos;
    drafts.clear(this.draftId);
    for (const photo of photos) if (photo.upload) {
      api.request("/uploads/" + photo.upload.id, { method: "DELETE" }).catch(() => {});
    }
    this.finished = true;
    wx.navigateBack();
  }
});
