import assert from "node:assert/strict";
import test from "node:test";
import { bindDraftEditor } from "../demo/journal-editor.js";

function desk(t, persist = async () => {}, options = {}) {
  const elements = {};
  const rights = {};
  for (const key of ["title", "date", "time", "place", "mine", "yours", "photo", "tags", "stage"]) {
    elements[key] = { value: "", focus() {} };
  }
  const controls = new Map();
  const form = {
    elements,
    querySelectorAll(key) { return key === "[data-keep-photo]" ? (form.keepPhotos || []) : []; },
    querySelector(key) {
      if (key === "[data-photo-retain]") return null;
      if (!controls.has(key)) controls.set(key, {});
      return controls.get(key);
    },
    reset() {
      for (const field of Object.values(elements)) field.value = "";
    }
  };
  Object.defineProperty(elements, "namedItem", { value: key => elements[key] });
  t.mock.method(globalThis, "FormData", function (f) {
    return { get: key => f.elements[key].value };
  });
  const panel = { hidden: true }, commits = [], messages = [];
  const editor = bindDraftEditor(form, panel, {
    persist,
    allows: key => rights[key] !== false,
    committed: (note, select) => commits.push({ note, select }),
    notify: text => messages.push(text),
    ...options
  });
  return {
    editor, panel, elements, commits, messages, rights,
    control: key => form.querySelector(key),
    keepPhotos(values) { form.keepPhotos = values; form.oninput(); },
    input(key, value) { elements[key].value = value; form.oninput(); },
    submit() { return form.onsubmit({ preventDefault() {} }); }
  };
}

function existing(revision, title) {
  return { id: "draft:1", revision, fields: { title, mine: "今天" }, date: "2026-12-01",
    tags: [], assets: [] };
}

function confirmWith(t, confirm) {
  const oldWindow = globalThis.window;
  globalThis.window = { confirm };
  t.after(() => { if (oldWindow) globalThis.window = oldWindow; else delete globalThis.window; });
}

test("written Markdown credits each paragraph to the correct person", async t => {
  const d = desk(t);
  d.editor.open();
  d.input("title", "车站");
  d.input("mine", "我收着车票。");
  d.input("yours", "我记得钟声。");
  await d.submit();
  const { source } = d.commits[0].note;
  assert.ok(source.includes("## longlong 的回忆\n\n我收着车票。"));
  assert.ok(source.includes("## jingjing 的回忆\n\n我记得钟声。"));
});

test("typing during save keeps the current text and advances the next edit's revision", async t => {
  let release;
  const writes = [];
  const d = desk(t, (note, revision) => {
    writes.push({ note, revision });
    if (writes.length === 1) return new Promise(resolve => { release = resolve; });
  });
  d.editor.open();
  d.input("title", "散步");
  d.input("mine", "第一段");
  const first = d.submit();
  await d.submit();
  d.input("mine", "第一段和后来想起的一句");
  release();
  await first;
  assert.equal(writes.length, 1);
  assert.equal(writes[0].note.fields.mine, "第一段");
  assert.equal(d.panel.hidden, false);
  assert.equal(d.elements.mine.value, "第一段和后来想起的一句");
  await d.submit();
  assert.equal(writes[1].note.id, writes[0].note.id);
  assert.equal(writes[1].revision, writes[0].note.revision);
  assert.equal(writes[1].note.fields.mine, "第一段和后来想起的一句");
  assert.equal(d.panel.hidden, true);
});

test("reopening a newer revision asks before replacing edits, then saves the new base", async t => {
  const writes = [];
  const d = desk(t, (note, revision) => writes.push(revision));
  const first = existing("v1", "原版"), newer = existing("v2", "已在别处修改");
  d.editor.open(first);
  d.input("title", "我的修改");
  let discard = false;
  confirmWith(t, () => discard);
  d.editor.open(newer);
  assert.equal(d.elements.title.value, "我的修改");
  discard = true;
  d.editor.open(newer);
  assert.equal(d.elements.title.value, "已在别处修改");
  await d.submit();
  assert.deepEqual(writes, ["v2"]);
});

test("failed saves keep the editor and allow retry", async t => {
  let attempts = 0;
  const d = desk(t, () => { if (++attempts === 1) throw new Error("存储已满"); });
  d.editor.open(existing("v1", "小满"));
  d.input("mine", "河边的灯");
  await d.submit();
  assert.equal(d.commits.length, 0);
  assert.match(d.messages.at(-1), /存储已满/);
  assert.equal(d.elements.mine.value, "河边的灯");
  assert.equal(d.panel.hidden, false);
  await d.submit();
  assert.equal(d.commits.length, 1);
  assert.equal(d.panel.hidden, true);
});

test("a completed save respects a different editor opened while storage was busy", async t => {
  let release;
  const d = desk(t, () => new Promise(resolve => { release = resolve; }));
  confirmWith(t, () => true);
  d.editor.open(existing("v1", "第一篇"));
  d.input("mine", "去河边");
  const writing = d.submit();
  d.editor.open({ ...existing("v2", "第二篇"), id: "draft:2" });
  d.input("mine", "去公园");
  release();
  await writing;
  assert.equal(d.commits[0].select, false);
  assert.equal(d.panel.hidden, false);
  assert.equal(d.elements.mine.value, "去公园");
});

test("deleting the saved original preserves unsaved edits and its photo as a new note", async t => {
  const d = desk(t);
  const old = existing("v1", "带照片的小记");
  old.assets.push({ path: "photos/original.jpg", blob: new Blob(["示例照片"]) });
  d.editor.open(old);
  d.input("mine", "将这几句另存");
  assert.equal(d.editor.removed(old), true);
  await d.submit();
  const saved = d.commits[0].note;
  assert.notEqual(saved.id, old.id);
  assert.equal(saved.fields.mine, "将这几句另存");
  assert.equal(saved.assets[0], old.assets[0]);
});

test("a phone file picker can save a JPEG supplied with a generic MIME type", async t => {
  const d = desk(t);
  d.editor.open(existing("v1", "纸灯"));
  const bytes = [255, 216, 24, 0, 255, 217];
  d.input("photo", new File([Uint8Array.from(bytes)], "相片.JPG", {
    type: "application/octet-stream"
  }));
  await d.submit();
  const asset = d.commits[0].note.assets[0];
  assert.equal(asset.path, "photos/original.jpg");
  assert.equal(asset.blob.type, "image/jpeg");
  assert.deepEqual([...new Uint8Array(await asset.blob.arrayBuffer())], bytes);
});

test("journey stages survive edits and Markdown exports while retaining personal tags", async t => {
  const d = desk(t);
  const note = { ...existing("v1", "初见"), tags: ["咖啡", "相识"] };
  d.editor.open(note);
  assert.equal(d.elements.stage.value, "know");
  assert.equal(d.elements.tags.value, "咖啡");
  d.input("stage", "love");
  await d.submit();
  const saved = d.commits[0].note;
  assert.deepEqual(saved.tags, ["咖啡", "相爱"]);
  assert.match(saved.source, /tags: \["咖啡","相爱"\]/);
  assert.deepEqual(note.tags, ["咖啡", "相识"]);
  d.editor.open(saved);
  assert.equal(d.elements.stage.value, "love");
  assert.equal(d.elements.tags.value, "咖啡");
});


test("imported cloud Markdown remains exact when changing visibility", async t => {
  const d = desk(t);
  d.elements.source = { value: "", focus() {} };
  d.elements.published = { value: "", checked: false };
  const source = '\uFEFF---\r\ntitle: "旧照片"\r\ndate: 2026-11-28\r\n---\r\n'
    + '# 旧照片\r\n照片之前。\r\n![灯](photos/lamp.jpg)\r\n照片之后。\r\n';
  const note = { id: "draft:imported", revision: "v1", path: "imported.md", source,
    date: "2026-11-28", tags: [], assets: [] };
  d.editor.open(note);
  assert.equal(d.elements.source.value, source);
  d.elements.published.checked = true;
  await d.submit();
  assert.equal(d.commits[0].note.source, source);
  assert.equal(d.commits[0].note.published, true);
  assert.equal(d.commits[0].note.fields, undefined);
});

test("removing a Markdown photo reference removes only its attachment from the save", async t => {
  const d = desk(t);
  d.elements.source = { value: "", focus() {} };
  const source = '---\ntitle: 旧照片\ndate: 2026-11-28\n---\n'
    + '# 旧照片\n![灯](photos/lamp.jpg)\n![茶](photos/tea.jpg)\n';
  const assets = [
    { id: "photo-lamp", path: "photos/lamp.jpg" },
    { id: "photo-tea", path: "photos/tea.jpg" }
  ];
  const note = { id: "draft:imported", revision: "v1", path: "2026-11-28.markdown",
    source, date: "2026-11-28", tags: [], assets };
  d.editor.open(note);
  d.input("source", source.replace('![灯](photos/lamp.jpg)\n', ''));
  await d.submit();
  assert.equal(d.commits.length, 1);
  assert.deepEqual(d.commits[0].note.assets, [assets[1]]);
  assert.equal(d.commits[0].note.path, note.path);
  assert.deepEqual(note.assets, assets);
});

test("unrelated permission switches preserve the current editor and its unsaved text", async t => {
  const d = desk(t);
  d.editor.open(existing("v1", "晚饭"));
  d.input("mine", "还没保存的这一句");
  d.rights.notesDelete = false;
  d.rights.anniversaryManage = false;
  d.rights.notesPublish = false;
  d.editor.syncPermissions();
  assert.equal(d.panel.hidden, false);
  assert.equal(d.elements.mine.value, "还没保存的这一句");
  assert.equal(d.control("[type=submit]").disabled, false);
  await d.submit();
  assert.equal(d.commits[0].note.fields.mine, "还没保存的这一句");
});

test("revoking editing blocks forced saves, retains text and supports re-enabling", async t => {
  const d = desk(t);
  d.editor.open(existing("v1", "傍晚"));
  d.input("mine", "保留这段草稿供备份");
  d.rights.notesEdit = false;
  d.editor.syncPermissions();
  assert.equal(d.control("[type=submit]").disabled, true);
  assert.match(d.control("[data-permission-notice]").textContent, /Markdown/);
  await d.submit();
  assert.equal(d.commits.length, 0);
  assert.equal(d.elements.mine.value, "保留这段草稿供备份");
  assert.match(d.messages.at(-1), /编辑小记/);
  d.rights.notesEdit = true;
  d.editor.syncPermissions();
  await d.submit();
  assert.equal(d.commits[0].note.fields.mine, "保留这段草稿供备份");
});

test("text-only edits retain existing photos when photo management is off", async t => {
  const d = desk(t);
  const old = existing("v1", "一张合照");
  old.assets = [{ id: "photo-1", path: "photos/original.jpg", url: "/api/photos/photo-1" }];
  d.rights.photosManage = false;
  d.editor.open(old);
  d.input("mine", "这张照片里的我们");
  assert.equal(d.elements.photo.disabled, true);
  assert.equal(d.control("[type=submit]").disabled, false);
  await d.submit();
  assert.equal(d.commits[0].note.fields.mine, "这张照片里的我们");
  assert.deepEqual(d.commits[0].note.assets, old.assets);
});

test("revoking photos after selection blocks saving without dropping the upload", async t => {
  const d = desk(t);
  d.editor.open(existing("v1", "新照片"));
  d.elements.photo.files = [new File(["photo"], "picture.jpg", { type: "image/jpeg" })];
  d.rights.photosManage = false;
  d.editor.syncPermissions();
  assert.equal(d.control("[type=submit]").disabled, true);
  await d.submit();
  assert.equal(d.commits.length, 0);
  assert.match(d.messages.at(-1), /管理照片/);
  assert.equal(d.elements.photo.files[0].name, "picture.jpg");
  d.rights.photosManage = true;
  d.editor.syncPermissions();
  await d.submit();
  assert.equal(await d.commits[0].note.assets[0].blob.text(), "photo");
});

test("published text and withdrawal both require publishing permission", async t => {
  const d = desk(t);
  d.elements.published = { value: "", checked: false };
  d.editor.open({ ...existing("v1", "公开的相遇"), published: true });
  d.input("mine", "想补的一句");
  d.rights.notesPublish = false;
  d.editor.syncPermissions();
  assert.equal(d.elements.published.disabled, true);
  await d.submit();
  assert.equal(d.commits.length, 0);
  d.elements.published.checked = false;
  await d.submit();
  assert.equal(d.commits.length, 0);
  assert.equal(d.elements.mine.value, "想补的一句");
  assert.match(d.messages.at(-1), /公开与撤回/);
});

test("entry editing preserves, changes and clears optional Beijing event time", async t => {
  const d = desk(t);
  const old = { ...existing("v1", "旧记录"), time: "22:20" };
  d.editor.open(old);
  assert.equal(d.elements.time.value, "22:20");
  d.input("time", "09:05");
  await d.submit();
  const saved = d.commits[0].note;
  assert.equal(saved.time, "09:05");
  assert.match(saved.source, /time: "09:05"/);
  d.editor.open(saved);
  d.input("time", "");
  await d.submit();
  assert.doesNotMatch(d.commits[1].note.source, /^time:/m);
});

test("plan memory prompts prefill date and place without overwriting an unsaved draft", t => {
  const d = desk(t);
  d.editor.openPrompt({ title: "一起看海", date: "2026-12-05", place: "海边" });
  assert.equal(d.elements.title.value, "一起看海");
  assert.equal(d.elements.date.value, "2026-12-05");
  assert.equal(d.elements.place.value, "海边");
  d.input("mine", "留下真实的回忆");
  d.editor.openPrompt({ title: "下一次旅行", date: "2027-01-01", place: "山间" });
  assert.equal(d.elements.title.value, "一起看海");
  assert.equal(d.elements.mine.value, "留下真实的回忆");
  assert.equal(d.commits.length, 0);
});

test("adding photos retains previous attachments and removes only unchecked ones", async t => {
  const d = desk(t);
  const old = existing("v1", "一起看海");
  old.assets = [{ id: "one", path: "photos/original.jpg" },
    { id: "two", path: "photos/old.png" }];
  d.editor.open(old);
  d.keepPhotos([{ value: old.assets[0].path, checked: false },
    { value: old.assets[1].path, checked: true }]);
  d.elements.photo.files = [
    new File(["a"], "a.jpg", { type: "image/jpeg" }),
    new File(["b"], "b.jpg", { type: "image/jpeg" })
  ];
  d.input("mine", "新照片");
  await d.submit();
  const saved = d.commits[0].note;
  assert.deepEqual(saved.assets.map(asset => asset.path),
    ["photos/old.png", "photos/original-2.jpg", "photos/original-3.jpg"]);
  assert.equal(saved.assets[0], old.assets[1]);
  assert.equal(saved.photos.length, 3);
  assert.equal(old.assets.length, 2);
});

test("reading a newer version keeps the draft and blocks overwriting the stale revision", async t => {
  let writes = 0;
  const fresh = { ...existing("v2", "新标题"), source: "# 对方已存的原文" };
  const d = desk(t, () => {
    writes++;
    throw Object.assign(new Error("更新冲突"), { status: 409 });
  }, { getLatest: async () => fresh });
  d.editor.open(existing("v1", "原版"));
  d.input("mine", "这是我的草稿");
  await d.submit();
  assert.equal(d.control("[data-edit-conflict]").hidden, false);
  await d.control("[data-review-latest]").onclick();
  assert.equal(d.control("[data-latest-source]").textContent, fresh.source);
  assert.equal(d.elements.mine.value, "这是我的草稿");
  assert.equal(d.control("[type=submit]").disabled, true);
  await d.submit();
  assert.equal(writes, 1);
});

test("identity changes during a read or ZIP build suppress the pending output", async t => {
  let active = true;
  let finish;
  let downloads = 0;
  const d = desk(t, () => {
    throw Object.assign(new Error("更新冲突"), { status: 409 });
  }, { active: () => active,
    getLatest: () => new Promise(resolve => { finish = resolve; }),
    saveFile: () => downloads++ });
  d.editor.open(existing("v1", "原版"));
  d.input("mine", "草稿");
  await d.submit();
  const review = d.control("[data-review-latest]").onclick();
  const zip = d.control("[data-draft-zip]").onclick();
  active = false;
  finish({ revision: "v2", source: "不应显示" });
  await Promise.all([review, zip]);
  assert.equal(downloads, 0);
  assert.equal(d.control("[data-latest-source]").textContent, "");
});

test("deleting a refreshed note passes its downloaded photos to the open editor", async t => {
  const d = desk(t);
  const old = existing("v1", "保留原图");
  const asset = { id: "photo1", path: "photos/original.jpg", url: "/api/photos/photo1" };
  old.assets.push(asset);
  d.editor.open(old);
  d.input("mine", "继续写");
  const blob = new Blob(["原图"]);
  const deleted = { ...old, assets: [{ ...asset, blob }] };
  assert.equal(d.editor.removed(deleted), true);
  await d.submit();
  const { note } = d.commits[0];
  assert.notEqual(note.id, old.id);
  assert.equal(note.fields.mine, "继续写");
  assert.equal(note.assets[0].blob, blob);
});
