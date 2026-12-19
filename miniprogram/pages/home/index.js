/* global Page, wx */
const api = require("../../lib/api");
const notes = require("../../lib/notes");
const { busy } = require("../../lib/ui");

Page({
  data: { connected: api.connected, signedIn: false, cards: [], query: "", canCreate: false },
  onShow() {
    const active = api.token();
    if (active !== this.active || !active) {
      this.active = active;
      this.rows = [];
      this.setData({ cards: [], canCreate: false, signedIn: Boolean(active) });
    }
    this.reload();
  },
  async reload() {
    await busy(this, async () => {
      if (this.active) {
        const session = await api.request("/session");
        this.setData({ canCreate: Boolean(session.permissions?.notesCreate) });
      }
      this.rows = await notes.list();
      this.filter();
    });
    if (this.active !== api.token()) {
      this.active = "";
      this.rows = [];
      this.setData({ signedIn: false, cards: [], canCreate: false });
    }
  },
  async onPullDownRefresh() {
    try { await this.reload(); }
    finally { wx.stopPullDownRefresh(); }
  },
  filter() {
    const cards = notes.findNotes(this.rows || [], this.data.query).map(note => ({
      id: note.id, date: note.date, title: note.title, place: note.place,
      excerpt: notes.displayBody(note.body).slice(0, 90),
      photoCount: note.assets.length, published: note.published, cover: note.assets[0]?.local || ""
    }));
    this.setData({ cards });
  },
  query(event) { this.setData({ query: event.detail.value }); this.filter(); },
  account() { wx.switchTab({ url: "/pages/account/index" }); },
  create() { wx.navigateTo({ url: "/pages/editor/index" }); },
  open(event) {
    const id = encodeURIComponent(event.currentTarget.dataset.id);
    wx.navigateTo({ url: "/pages/detail/index?id=" + id });
  }
});
