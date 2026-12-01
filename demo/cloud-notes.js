import { parseNote } from "./markdown.js";
import { accessState, apiFetch, requireWrite } from "./access.js";

function cloudRecord(record) {
  const parsed = parseNote(record.path, record.source);
  return { ...parsed, ...record, assets: record.assets || [] };
}

export async function loadCloudNotes() {
  if (accessState().offline) return [];
  const result = await apiFetch("/api/notes");
  return result.notes.map(cloudRecord);
}

function uploadForm(note, revision) {
  const form = new FormData();
  const assets = note.assets.map((asset, index) => {
    if (asset.id && revision !== undefined) return { path: asset.path, id: asset.id };
    if (!asset.blob) throw new Error("配图尚未加载，请重新选择照片。");
    const field = "file" + index;
    form.append(field, asset.blob, asset.path.split("/").pop());
    return { path: asset.path, field };
  });
  const payload = {
    path: note.path, source: note.source, fields: note.fields,
    published: Boolean(note.published), revision, assets
  };
  form.append("note", JSON.stringify(payload));
  return form;
}

export async function cloudNoteAction(action, value, revision) {
  if (action === "getAll") return loadCloudNotes();
  requireWrite();
  const id = action === "delete" ? value : value.id;
  const path = "/api/notes/" + encodeURIComponent(id);
  if (action === "delete") {
    return apiFetch(path, { method: "DELETE", body: JSON.stringify({ revision }) });
  }
  if (action !== "put") throw new Error("不支持的小记操作。");
  const result = await apiFetch(path, { method: "PUT", body: uploadForm(value, revision) });
  const saved = cloudRecord(result.note);
  saved.assets = saved.assets.map(asset => {
    const local = value.assets.find(item => item.path === asset.path);
    return local?.blob ? { ...asset, blob: local.blob } : asset;
  });
  Object.assign(value, saved);
  return value;
}

export async function downloadNoteAssets(note) {
  requireWrite();
  const assets = [];
  for (const asset of note.assets || []) {
    if (asset.blob) assets.push(asset);
    else {
      const response = await fetch(asset.url, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error("配图读取失败，请刷新权限后重试。");
      assets.push({ ...asset, blob: await response.blob() });
    }
  }
  return { ...note, assets };
}

export async function privateCloudCopy(note) {
  requireWrite();
  const source = await downloadNoteAssets(note);
  const copy = {
    ...source, id: "draft:" + crypto.randomUUID(), revision: undefined, published: false,
    assets: source.assets.map(({ path, blob }) => ({ path, blob }))
  };
  return cloudNoteAction("put", copy);
}
