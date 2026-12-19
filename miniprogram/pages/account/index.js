/* global Page */
const api = require("../../lib/api");
const notes = require("../../lib/notes");
const { busy } = require("../../lib/ui");

Page({
  data: { connected: api.connected, access: null, email: "", password: "" },
  onShow() {
    this.setData({ access: null });
    if (api.token()) busy(this, () => this.refresh());
  },
  async refresh() {
    const access = await api.request("/session");
    this.setData({ access });
  },
  email(event) { this.setData({ email: event.detail.value }); },
  password(event) { this.setData({ password: event.detail.value }); },
  async login() {
    await busy(this, async () => {
      const email = this.data.email.trim();
      const password = this.data.password;
      if (!email || !password) throw Error("请填写邮箱和密码。");
      await api.login(email, password);
      this.setData({ password: "" });
      await this.refresh();
    });
  },
  async logout() {
    await busy(this, async () => {
      try { await api.logout(); }
      finally {
        notes.reset("");
        this.setData({ access: null, email: "", password: "" });
      }
    });
  }
});
