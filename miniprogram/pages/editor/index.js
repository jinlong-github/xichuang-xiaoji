/* global Page */
const api = require("../../lib/api");
const notes = require("../../lib/notes");
const editor = require("../../lib/editor");
const { beijingDay } = require("../../lib/shared/story-time");
const { busy, back, toast } = require("../../lib/ui");

const editable = ["title", "date", "time", "place", "tags", "body", "mine", "yours"];
function fieldsFor(note) {
  if (!note) return { title: "", date: beijingDay(), time: "", place: "", tags: "",
    body: "", mine: "", yours: "", published: false };
  return { title: note.title, date: note.date, time: note.time || "", place: note.place,
    tags: note.tags.join("，"), body: note.body, mine: note.fields?.mine || "",
    yours: note.fields?.yours || "", published: note.published };
}

Page({
  data: { fields: fieldsFor(), fresh: [], ready: false, storedCount: 0 },
  onLoad(query) {
    busy(this, async () => {
      this.original = query.id ? notes.get(query.id) : null;
      if (query.id && !this.original) throw Error("小记未读取，请返回列表重新打开。");
      const { permissions } = await api.request("/session");
      const required = this.original ? "notesEdit" : "notesCreate";
      if (!permissions[required] || (this.original?.published && !permissions.notesPublish)) {
        throw Error("当前账号无权编辑这篇小记。");
      }
      this.account = api.token();
      this.setData({ fields: fieldsFor(this.original), ready: true,
        storedCount: this.original?.assets.length || 0, canPublish: permissions.notesPublish,
        canUpload: permissions.photosManage });
    });
  },
  field(event) {
    const field = event.currentTarget.dataset.field;
    if (editable.includes(field)) this.setData({ ["fields." + field]: event.detail.value });
  },
  published(event) { this.setData({ "fields.published": event.detail.value }); },
  async choose() {
    await busy(this, async () => {
      const { fresh, storedCount } = this.data;
      const count = 8 - fresh.length - storedCount;
      if (count < 1) throw Error("每篇最多 8 张照片。");
      const size = fresh.reduce((sum, file) => sum + file.size, 0);
      const more = await editor.select(count, editor.maxPayload - size);
      this.setData({ fresh: [...fresh, ...more] });
    });
  },
  discard(event) {
    this.setData({ fresh: this.data.fresh.filter((_, i) => i !== event.currentTarget.dataset.i) });
  },
  async save() {
    await busy(this, async () => {
      if (this.account !== api.token()) throw Error("账号已变化，请重新打开编辑页。");
      await editor.save(this.data.fields, this.data.fresh, this.original);
      notes.reset(api.token());
      toast("已同步保存");
      back();
    });
  }
});
