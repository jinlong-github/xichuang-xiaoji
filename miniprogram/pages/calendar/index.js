/* global Page, wx */
const api = require("../../lib/api");
const cal = require("../../lib/calendar");
const { beijingDay } = require("../../lib/shared/story-time");
const { shiftMonth, planKinds } = require("../../lib/shared/life-model");
const { dateKinds, encounterDates } = require("../../lib/shared/date-model");
const { busy, confirm } = require("../../lib/ui");

const day = beijingDay();
const empty = () => ({ items: [], revision: null });

Page({
  data: { connected: api.connected, month: day.slice(0, 7), day, calendar: [], dayPlans: [],
    upcoming: [], form: null, perms: {}, dayNames: ["一", "二", "三", "四", "五", "六", "日"] },
  onShow() {
    this.setData({ perms: {}, form: null });
    this.plans = empty();
    this.dates = empty();
    this.render();
    if (api.token()) this.refresh();
  },
  render() {
    const { month, day } = this.data;
    const dates = api.connected ? [...this.dates.items, ...(this.dates.today ?
      encounterDates(this.dates.today) : [])] : [
      { id: "demo", name: "示例 · 一起出游", kind: "trip", repeat: "once", date: day, fixed: true }
    ];
    this.setData(cal.view(month, day, this.plans.items, dates));
  },
  refresh() {
    return busy(this, async () => {
      const { permissions } = await api.request("/session");
      const [{ plans }, { dates }] = await Promise.all([
        api.request("/room/plans"), api.request("/room/dates")
      ]);
      this.plans = plans;
      this.dates = dates;
      this.setData({ perms: permissions });
      this.render();
    });
  },
  prev() { this.setData({ month: shiftMonth(this.data.month, -1) }); this.render(); },
  next() { this.setData({ month: shiftMonth(this.data.month, 1) }); this.render(); },
  pick(event) {
    const day = event.currentTarget.dataset.day;
    if (!day) return;
    this.setData({ day, form: null });
    this.render();
  },
  account() { wx.switchTab({ url: "/pages/account/index" }); },
  newForm(event) {
    const type = event.currentTarget.dataset.type;
    this.openForm({ type, title: "", date: this.data.day, kind: 0,
      place: "", detail: "", annual: false });
  },
  edit(event) {
    const { type, id } = event.currentTarget.dataset;
    const item = (type === "plan" ? this.plans : this.dates).items.find(row => row.id === id);
    if (!item) return;
    const form = type === "plan" ? cal.editPlan(item) :
      cal.editDate(item, Number(this.data.month.slice(0, 4)));
    this.openForm(form);
  },
  openForm(form) {
    this.setData({ form, kindNames: (form.type === "plan" ? planKinds : dateKinds)
      .map(kind => kind.cn) });
  },
  closeForm() { this.setData({ form: null }); },
  field(event) {
    const field = event.currentTarget.dataset.field;
    if (!["title", "date", "kind", "place", "detail", "annual"].includes(field)) return;
    this.setData({ ["form." + field]: field === "kind" ? Number(event.detail.value) :
      event.detail.value });
  },
  async mutate(type, input) {
    const resource = type === "plan" ? "plans" : "dates";
    const result = await api.request("/room/" + resource, {
      method: "PUT", data: { ...input, revision: this[resource].revision }
    });
    this[resource] = result[resource];
    this.render();
  },
  save() {
    return busy(this, async () => {
      const form = this.data.form;
      const input = form.type === "date" ? cal.dateState(form, dateKinds) :
        { title: form.title, date: form.date, kind: planKinds[form.kind].id,
          place: form.place, detail: form.detail };
      await this.mutate(form.type, { ...input, action: form.id ? "edit" : "add", id: form.id });
      this.setData({ form: null, day: form.date, month: form.date.slice(0, 7) });
      this.render();
    });
  },
  toggle(event) {
    const item = this.plans.items.find(plan => plan.id === event.currentTarget.dataset.id);
    if (item) busy(this, () => this.mutate("plan", { action: "toggle", id: item.id,
      done: !item.done }));
  },
  async remove(event) {
    const { type, id } = event.currentTarget.dataset;
    if (await confirm("确定删除此条目？")) {
      await busy(this, () => this.mutate(type, { action: "remove", id }));
    }
  }
});
