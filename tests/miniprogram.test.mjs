import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { harness } from "./miniprogram-harness.mjs";

const root = new URL("../", import.meta.url);
const plain = value => JSON.parse(JSON.stringify(value));

test("native entrypoints, handlers, models, and syntax validate without a framework build", () => {
  execFileSync(process.execPath, ["scripts/prepare-miniprogram.mjs", "--check"], { cwd: root });
  execFileSync(process.execPath, ["scripts/check-miniprogram.mjs"], { cwd: root });
});

test("web sample photos feed native dashboard, timeline and album, with separate story opening",
  async () => {
  const h = harness();
  const home = h.open("home");
  await home.reload();
  assert.equal(home.data.rows.length, 8);
  assert.equal(home.data.covers.map(item => item.id).join(","),
    "sample-strawberry,sample-train,sample-tea,sample-rain");
  assert.equal(home.data.recent.length, 3);
  assert.equal(home.data.months[0].label, "2026 年 11 月");
  home.axis();
  assert.equal(home.data.axisOpen, true);
  home.query({ detail: { value: "草莓留给你" } });
  await home.search();
  assert.equal(home.data.rows.length, 1);
  assert.equal(home.data.recent[0].id, "sample-strawberry");
  await home.clear();
  assert.equal(home.data.rows.length, 8);

  const album = h.open("album");
  await album.reload();
  assert.equal(album.data.count, 8);
  assert.equal(album.data.portraits[0].id, "sample-strawberry");
  assert.ok(album.data.portraits.every(note => note.assets[0].local.startsWith("/assets/")));
  let url;
  h.wx.navigateTo = options => { url = options.url; };
  album.open({ detail: { id: "sample-strawberry", photoId: "strawberry" } });
  assert.equal(url, "/pages/photo/index?id=sample-strawberry&photo=strawberry");
  const viewer = h.open("photo");
  await viewer.onLoad({ id: "sample-strawberry", photo: "strawberry" });
  assert.equal(viewer.data.current, 0);
  assert.equal(viewer.data.photos[0].src, "/assets/cafe.jpg");
  viewer.story();
  assert.equal(url, "/pages/detail/index?id=sample-strawberry");
  album.story({ detail: { id: "sample-train" } });
  assert.equal(url, "/pages/detail/index?id=sample-train");
  viewer.onUnload();
});

test("editor preserves imported Markdown and relative photos, removes only selected local refs",
() => {
  const model = harness().load("lib/editor-model");
  const original = { id: "id", path: "journal/one.md", revision: "r1", title: "原题",
    date: "2026-01-01", tags: [], body: "原文\n![保留](../keep.jpg)\n![移除](drop.jpg)",
    published: false };
  const fields = model.initial(original);
  const data = model.payload(fields, [{ id: "k", path: "keep.jpg" },
    { upload: { id: "new" }, path: "journal/new.jpg" }]);
  assert.ok(data.source.includes("![保留](../keep.jpg)"));
  assert.ok(!data.source.includes("![移除]"));
  assert.ok(data.source.includes("![小记配图](new.jpg)"));
  assert.equal(data.revision, "r1");
  assert.equal(data.fields, null);
  assert.deepEqual(plain(data.assets), [{ id: "k" }, { id: "new" }]);
});

test("structured editor retains both writers, privacy and photo order without duplicate prose",
() => {
  const h = harness(), model = h.load("lib/editor-model");
  const fields = { ...model.initial(), title: "一起看海", mine: "L 的回忆", yours: "J 的回忆" };
  const result = model.payload(fields, [{ id: "one", path: "one.jpg" },
    { id: "two", path: "two.jpg" }]);
  assert.equal(result.published, false);
  assert.equal(result.revision, null);
  assert.equal(result.source.match(/L 的回忆/g).length, 1);
  assert.ok(result.source.indexOf("one.jpg") < result.source.indexOf("two.jpg"));
  assert.throws(() => model.payload({ ...fields, mine: "", yours: "" }, []), /至少/);
});

test("drafts are isolated by account and clear only that account's persisted photos", () => {
  const h = harness({ connected: true });
  const api = h.load("lib/transport"), drafts = h.load("lib/drafts");
  const session = subject => ({ subject, token: subject.repeat(43),
    expiresAt: Date.now() + 100000 });
  api.store(session("a"));
  drafts.save("new", { fields: { mine: "私密 A" }, photos: [] });
  api.store(session("b"));
  assert.equal(drafts.read("new"), null);
  drafts.save("new", { fields: { mine: "私密 B" }, photos: [] });
  drafts.clearAccount();
  assert.equal(drafts.read("new"), null);
  api.store(session("a"));
  assert.equal(drafts.read("new").fields.mine, "私密 A");
});

test("stale network results are rejected after an account switch", async () => {
  let finish;
  const h = harness({ connected: true, wx: { request: options => { finish = options.success; } } });
  const api = h.load("lib/transport");
  api.store({ token: "a".repeat(43), subject: "a", expiresAt: Date.now() + 100000 });
  const pending = api.request("/notes");
  api.store({ token: "b".repeat(43), subject: "b", expiresAt: Date.now() + 100000 });
  finish({ statusCode: 200, data: { notes: [{ title: "A only" }] } });
  await assert.rejects(pending, /账号已变化/);
});

test("failed upload retry reuses the checkpoint, stable note ID, and revision", async () => {
  const calls = [], checkpoints = [];
  let failures = 1;
  const api = { scope: () => "owner", upload: async (path, form, progress) => {
    calls.push({ path, form });
    if (path === "second" && failures--) throw Error("offline");
    progress({ progress: 100 });
    return { id: path, path: form.path, expiresAt: Date.now() + 1000000 };
  }, request: async (url, options) => {
    calls.push({ url, options });
    return { note: { id: "draft:one" } };
  }};
  const h = harness({ overrides: { "lib/transport.js": api } });
  const model = h.load("lib/editor-model"), saver = h.load("lib/save-note");
  const fields = { ...model.initial(), id: "draft:one", title: "hello", mine: "mine" };
  const photos = [{ local: "first", path: "first.jpg" }, { local: "second", path: "second.jpg" }];
  await assert.rejects(saver.save(fields, photos, () => {},
    checkpoint => checkpoints.push(plain(checkpoint))), /offline/);
  await saver.save(fields, checkpoints[0], () => {}, () => {});
  assert.equal(calls.filter(call => call.path === "first").length, 1);
  const write = calls.find(call => call.url);
  assert.equal(write.url, "/notes/draft%3Aone");
  assert.equal(write.options.data.revision, null);
});

test("photo selection obtains privacy consent before opening album and persists selected files",
async () => {
  const order = [];
  const h = harness({ wx: {
    requirePrivacyAuthorize: ({ success }) => { order.push("privacy"); success(); },
    chooseMedia: ({ success }) => {
      order.push("choose"); success({ tempFiles: [{ size: 100, tempFilePath: "tmp" }] });
    },
    getImageInfo: ({ success }) => success({ type: "jpeg", width: 100, height: 100 }),
    saveFile: ({ success }) => { order.push("persist"); success({ savedFilePath: "saved" }); }
  } });
  const photos = await h.load("lib/pick-photo").pick(1, "dir/note.md");
  assert.deepEqual(order, ["privacy", "choose", "persist"]);
  assert.equal(photos[0].local, "saved");
  assert.ok(photos[0].path.startsWith("dir/"));
});

test("server conflict keeps draft intact and never silently retries with a newer revision",
async () => {
  const calls = [];
  const h = harness({ overrides: { "lib/transport.js": {
    scope: () => "a", request: async (url, data) => {
      calls.push({ url, data }); throw Object.assign(Error("conflict"), { status: 409 });
    }
  } } });
  const fields = { ...h.load("lib/editor-model").initial(), title: "test", mine: "text",
    revision: "old" };
  const save = h.load("lib/save-note").save;
  await assert.rejects(save(fields, [], () => {}, () => {}), { status: 409 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].data.data.revision, "old");
});

test("a lost save response reconciles structured fields without duplicate writes", async () => {
  let actual, requests = 0;
  const h = harness({ overrides: { "lib/transport.js": {
    scope: () => "a", connected: true,
    request: async (url, options) => {
      if (!options) return { note: actual };
      requests++;
      actual = { id: "draft:one", source: options.data.source, published: false,
        fields: { ...options.data.fields, title: "标题", date: "2026-01-01", place: "" } };
      throw Error("response lost");
    }
  } } });
  const fields = { ...h.load("lib/editor-model").initial(), id: "draft:one",
    title: "标题", mine: "不会重复", date: "2026-01-01" };
  const note = await h.load("lib/save-note").save(fields, [], () => {}, () => {});
  assert.equal(note.id, fields.id);
  assert.equal(requests, 1);
});

test("feed cards omit full Markdown and large structured fields from setData payloads", () => {
  const note = { id: "big", title: "big", date: "2026-01-01", place: "", published: false,
    assets: [], source: "a".repeat(100000), fields: { mine: "a".repeat(100000) } };
  const result = harness().load("lib/notes").card(note);
  assert.equal(result.source, undefined);
  assert.equal(result.fields, undefined);
  assert.equal(result.excerpt.length, 90);
  assert.ok(JSON.stringify(result).length < 1000);
});

test("quick editor accepts a sentence or photo without requiring title or place", async () => {
  const h = harness(), model = h.load("lib/editor-model");
  const { parseNote } = h.load("lib/shared/markdown");
  const { beijingDay } = h.load("lib/shared/story-time");
  const base = model.initial();
  assert.equal(base.date, beijingDay());
  const quick = model.payload({ ...base, mine: "楼下桂花开了。回来时再闻了一次。" }, []);
  const note = parseNote(quick.path, quick.source);
  assert.equal(note.title, "楼下桂花开了");
  assert.equal(note.place, "");
  assert.equal(quick.published, false);
  const photo = model.payload(base, [{ id: "p", path: "one.jpg" }]);
  assert.equal(parseNote(photo.path, photo.source).title, base.date + " 的小记");
  const edited = model.initial({ title: "旧标题", date: base.date,
    fields: { mine: "新正文。", yours: "另一段。" } });
  const kept = model.payload(edited, []);
  assert.equal(parseNote(kept.path, kept.source).title, "旧标题");
  assert.equal(kept.fields.yours, "另一段。");
  assert.throws(() => model.payload(base, []), /至少/);
  const editor = h.open("editor");
  assert.equal(editor.data.moreFields, false);
  editor.toggleMore();
  assert.equal(editor.data.moreFields, true);
});

test("photo viewer requests only originals with auth header and releases temp files", async () => {
  const downloads = [], released = [];
  const h = harness({ connected: true, wx: {
    request({ success }) {
      success({ statusCode: 200, data: { note: { id: "n", title: "note", assets: [
        { id: "one", url: "/api/photos/one", thumbnail: "/api/photos/one?variant=thumb" },
        { id: "two", url: "/api/photos/two", thumbnail: "/api/photos/two?variant=thumb" }
      ] } } });
    },
    downloadFile({ url, header, success }) {
      downloads.push({ url, header });
      success({ statusCode: 200, tempFilePath: "/tmp/photo-" + downloads.length });
    },
    getFileSystemManager: () => ({ unlink({ filePath }) { released.push(filePath); } })
  } });
  h.load("lib/transport").store({ subject: "u", token: "header-secret",
    expiresAt: Date.now() + 30000 });
  const viewer = h.open("photo");
  await viewer.onLoad({ id: "n", photo: "two" });
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].url, "https://journal.example/api/mini/photos/two");
  assert.equal(downloads[0].header.Authorization, "Bearer header-secret");
  await viewer.swipe({ detail: { current: 0 } });
  assert.equal(downloads[1].url, "https://journal.example/api/mini/photos/one");
  await viewer.swipe({ detail: { current: 1 } });
  assert.equal(downloads.length, 2);
  viewer.onUnload();
  assert.deepEqual(released, ["/tmp/photo-1", "/tmp/photo-2"]);
});
