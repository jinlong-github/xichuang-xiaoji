const api = require("./transport");
const model = require("./editor-model");
const notes = require("./notes");

async function save(fields, photos, progress, checkpoint) {
  const account = api.scope();
  if (!account) throw Error("请先登录。");
  model.payload(fields, photos);
  const next = photos.map(photo => ({ ...photo }));
  for (let i = 0; i < next.length; i++) {
    const photo = next[i];
    if (photo.id || (photo.upload && photo.upload.expiresAt > Date.now() + 60000)) continue;
    if (api.scope() !== account) throw Error("账号已变化，请重新操作。");
    photo.upload = await api.upload(photo.local, { noteId: fields.id, path: photo.path },
      event => progress("正在上传第 " + (i + 1) + " 张 · " + event.progress + "%"));
    checkpoint(next);
  }
  if (api.scope() !== account) throw Error("账号已变化，请重新操作。");
  progress("正在保存这一页…");
  const payload = model.payload(fields, next);
  try {
    const result = await api.request("/notes/" + encodeURIComponent(fields.id),
      { method: "PUT", data: payload });
    notes.saved();
    return result.note;
  } catch (error) {
    if (error.status) throw error;
    // A transport error may occur after commit. Reconcile the same stable ID before retrying.
    const actual = await notes.get(fields.id).catch(() => null);
    if (actual?.source === payload.source && actual.published === payload.published &&
        (payload.fields === null ? actual.fields === null :
          actual.fields?.mine === payload.fields.mine &&
          actual.fields?.yours === payload.fields.yours)) {
      notes.saved();
      return actual;
    }
    throw Error("保存结果未确认，草稿仍在。请先到时光列表检查，再决定是否重试。");
  }
}
module.exports = { save };
