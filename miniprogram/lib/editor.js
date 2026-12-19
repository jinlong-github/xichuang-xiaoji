/* global wx */
const api = require("./api");
const { createMarkdown, parseNote, rasterType } = require("./shared/markdown");
const { multipart, readFile, maxPayload } = require("./multipart");
const pictures = { jpeg: "jpg", jpg: "jpg", png: "png", gif: "gif", webp: "webp", avif: "avif" };

function suffix() {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
}

function pickPhotos(count) {
  return new Promise((resolve, reject) => wx.chooseMedia({
    count, mediaType: ["image"], sizeType: ["compressed"],
    success: result => resolve(result.tempFiles),
    fail: error => /cancel/.test(error.errMsg) ? resolve([]) : reject(new Error("无法选择照片。"))
  }));
}

function extension(src) {
  return new Promise((resolve, reject) => wx.getImageInfo({
    src,
    success: image => pictures[image.type] ? resolve(pictures[image.type]) :
      reject(new Error("不支持该照片格式，请转换成 JPEG 或 PNG。")),
    fail: () => reject(new Error("无法读取照片，请重新选择。"))
  }));
}

async function select(count, remaining) {
  const selected = await pickPhotos(count);
  if (selected.reduce((size, file) => size + file.size, 0) > remaining) {
    throw Error("单次提交最多 7 MiB，请减少新照片或压缩后重试。");
  }
  return Promise.all(selected.map(async file => {
    const ext = await extension(file.tempFilePath);
    return { local: file.tempFilePath, name: "photo-" + suffix() + "." + ext,
      size: file.size, extension: ext };
  }));
}

function relativePath(notePath, name) {
  return notePath.split("/").slice(0, -1).concat(name).join("/");
}

async function form(note, fresh, stored) {
  const assets = stored.map(({ path, id }) => ({ path, id }));
  const files = [];
  for (const item of fresh) {
    const field = "photo" + files.length;
    assets.push({ path: relativePath(note.path, item.name), field });
    files.push({ field, extension: item.extension, type: rasterType(item.name),
      buffer: await readFile(item.local) });
  }
  return multipart({ ...note, assets }, files, "xichuang-" + suffix());
}

async function save(fields, fresh, original) {
  const active = api.token();
  if (!active) throw Error("请先登录。");
  const id = original?.id ?? ("note-" + suffix());
  const path = original?.path ?? (id + ".md");
  const { mine, yours, published, ...meta } = fields;
  const extra = fresh.map(item => "![](" + item.name + ")").join("\n");
  const body = extra ? meta.body.trimEnd() + "\n\n" + extra : meta.body;
  const source = createMarkdown({ ...meta, body });
  const noteFields = original && !original.fields && !mine && !yours ? null : { mine, yours };
  const note = { path, source, published, revision: original?.revision ?? null,
    fields: noteFields };
  const linked = new Set(parseNote(path, source).photos.map(photo => photo.path));
  const retained = (original?.assets || []).filter(asset => linked.has(asset.path));
  const payload = await form(note, fresh, retained);
  if (active !== api.token()) throw Error("账号已变化，请重新登录。");
  return api.request("/notes/" + encodeURIComponent(id), { method: "PUT", ...payload });
}
module.exports = { select, save, maxPayload };
