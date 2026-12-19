/* global Page, wx */
const api = require("../../lib/transport");
const auth = require("../../lib/auth");
const drafts = require("../../lib/drafts");
const ui = require("../../lib/page");

Page({
  data: { connected: api.connected, access: null, binding: false, email: "", password: "",
    consent: false, busy: false },
  onShow() {
    this.setData({ access: null });
    if (api.token()) ui.busy(this, async () => this.setData({ access: await auth.refresh() }));
  },
  consent(event) { this.setData({ consent: event.detail.value.length > 0 }); },
  email(event) { this.setData({ email: event.detail.value }); },
  password(event) { this.setData({ password: event.detail.value }); },
  login() {
    return ui.busy(this, async () => {
      if (!this.data.consent) throw Error("请先阅读并同意下方账号与隐私说明。");
      const result = await auth.login();
      if (result.bindingRequired) {
        this.ticket = result.ticket;
        this.setData({ binding: true, password: "" });
      } else this.setData({ access: result, binding: false });
    });
  },
  bind() {
    return ui.busy(this, async () => {
      const { email, password } = this.data;
      if (!email.trim() || !password) throw Error("请填写已开通的网站账号和密码。");
      try {
        const access = await auth.bind(this.ticket, email.trim(), password);
        this.ticket = "";
        this.setData({ access, binding: false });
      } finally { this.setData({ password: "" }); }
    });
  },
  cancelBind() { this.ticket = ""; this.setData({ binding: false, password: "" }); },
  async logout() {
    if (!await ui.confirm("退出会清除此设备的未发布草稿和下载图片，已保存的小记不会删除。")) return;
    await ui.busy(this, async () => {
      drafts.clearAccount();
      try { await auth.logout(); }
      finally { this.setData({ access: null, email: "", password: "", consent: false }); }
    });
  },
  privacy() {
    wx.showModal({ title: "账号与隐私说明", showCancel: false,
      content: "微信登录只用于确认你的微信身份。首次需要主动绑定已有网站账号，不会自动创建" +
        "账号、匹配邮箱或扩大权限。小记默认私密；选择照片前会请求隐私授权。草稿仅留在本机，" +
        "退出时清除；只有点击保存才将文字与照片发送到你配置的服务器。" });
  },
  contract() {
    if (wx.openPrivacyContract) wx.openPrivacyContract({
      fail: () => ui.toast("正式隐私指引需由管理员在微信后台配置。")
    });
  },
  home() { wx.switchTab({ url: "/pages/home/index" }); }
});
