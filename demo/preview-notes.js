import { parseNote, rasterType } from "./markdown.js";
import { thumbnailLimit } from "./photo-variant.js";
import { notePageSize, noteCursor, parseNoteCursor, compareNoteKeys } from "./note-page.js";
import { fail, expectPreview, touch, replacePreview } from "./preview-records.js";

function notePayload(form) {
  try {
    const value = JSON.parse(form.get("note"));
    if (typeof value.path !== "string" || typeof value.source !== "string" ||
      value.source.length > 300000 || !Array.isArray(value.assets)) throw new Error();
    if (value.assets.length > 8) throw new Error();
    const note = parseNote(value.path, value.source);
    const paths = value.assets.map(asset => asset.path);
    if (new Set(paths).size !== paths.length ||
      paths.some(path => !note.photos.some(photo => photo.path === path))) throw new Error();
    return value;
  } catch { fail(400, "小记格式或容量有误。"); }
}

function previewAsset(form, value, old) {
  if (typeof value.path !== "string" || !rasterType(value.path)) fail(400, "照片格式有误。");
  if (value.id) {
    const prior = old?.assets.find(asset => asset.id === value.id && asset.path === value.path);
    if (!prior || value.field || value.thumbField) fail(400, "未找到这张测试照片。");
    return prior;
  }
  const blob = form.get(value.field);
  if (!(blob instanceof Blob) || !blob.size || blob.size > 8 * 1024 * 1024 ||
    blob.type !== rasterType(value.path)) fail(400, "请选择有效照片（每张最多 8 MiB）。");
  const asset = { id: crypto.randomUUID(), path: value.path, blob };
  if (value.thumbField) {
    const thumbnail = form.get(value.thumbField);
    if (!(thumbnail instanceof Blob) || thumbnail.type !== "image/webp" ||
      !thumbnail.size || thumbnail.size >= blob.size || thumbnail.size > thumbnailLimit) {
      fail(400, "缩略图格式或容量无效。");
    }
    asset.thumbnailBlob = thumbnail;
  }
  return asset;
}

function saveNote(data, id, form) {
  const input = notePayload(form);
  const old = data.notes.find(note => note.id === id);
  expectPreview(input.revision, old);
  if (!old && data.notes.length >= 200) fail(409, "开发测试小记已达 200 篇。");
  const assets = input.assets.map(value => previewAsset(form, value, old));
  const uploaded = assets.filter((asset, index) => !input.assets[index].id);
  if (uploaded.reduce((size, asset) => size + asset.blob.size +
    (asset.thumbnailBlob?.size || 0), 0) > 20 * 1024 * 1024) {
    fail(413, "单篇测试小记的配图超过 20 MiB。");
  }
  const value = touch({ id, path: input.path, source: input.source,
    createdAt: old?.createdAt ?? old?.updatedAt ?? Date.now(),
    fields: input.fields ?? null, published: Boolean(input.published), assets });
  data.notes = replacePreview(data.notes, value);
  return { note: value };
}

function previewPage(data, query) {
  const cursor = parseNoteCursor(query.get("cursor"));
  const rows = data.notes.map(note => ({ note, id: note.id,
    created_at: note.createdAt ?? note.updatedAt ?? 0 })).sort(compareNoteKeys);
  const remaining = cursor ? rows.filter(row => compareNoteKeys(row, cursor) > 0) : rows;
  const page = remaining.slice(0, notePageSize);
  return { notes: page.map(row => row.note),
    nextCursor: remaining.length > notePageSize ? noteCursor(page.at(-1)) : null };
}

export function previewNotes(data, path, method, body) {
  const url = new URL(path, "https://preview.invalid");
  if (url.pathname === "/api/notes" && method === "GET") {
    return previewPage(data, url.searchParams);
  }
  const match = /^\/api\/notes\/([^/]+)$/.exec(path);
  if (!match) fail(404, "开发预览不支持此接口。");
  const id = decodeURIComponent(match[1]);
  if (!/^draft:[\w-]{1,100}$/.test(id)) fail(400, "小记编号无效。");
  if (method === "PUT") return saveNote(data, id, body);
  if (method === "DELETE") {
    const old = data.notes.find(note => note.id === id);
    if (!old) fail(409, "测试小记已删除。");
    expectPreview(body.revision, old);
    data.notes = data.notes.filter(note => note.id !== id);
    return { deleted: id };
  }
  fail(405, "开发预览不支持此操作。");
}
