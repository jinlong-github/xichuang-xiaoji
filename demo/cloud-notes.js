import { parseNote } from "./markdown.js";
import { previewMode, previewSlot } from "./preview-mode.js";
import { accessState, apiFetch, canReadPrivate } from "./access.js";
import { requireCollectionAccess, requireNoteAction } from "./journal-permissions.js";

function cloudRecord(record) {
  const parsed = parseNote(record.path, record.source);
  return { ...parsed, ...record, assets: record.assets || [] };
}

let pendingList;
let generation = 0;

function readScope() {
  return { access: accessState(), slot: previewMode() ? previewSlot() : null, generation };
}

function sameScope(a, b) {
  return a.access === b.access && a.slot === b.slot && a.generation === b.generation;
}

function invalidateList() {
  generation++;
  pendingList = undefined;
}

function startList(scope) {
  const entry = { scope };
  entry.promise = apiFetch("/api/notes").then(result => {
    if (!sameScope(scope, readScope())) throw new Error("账户权限已改变，请重新读取小记。");
    return result.notes.map(cloudRecord);
  }).finally(() => { if (pendingList === entry) pendingList = undefined; });
  pendingList = entry;
  return entry;
}

export async function loadCloudNotes() {
  if (accessState().offline) return [];
  const scope = readScope();
  const entry = pendingList && sameScope(pendingList.scope, scope) ?
    pendingList : startList(scope);
  const values = await entry.promise;
  if (!sameScope(scope, readScope())) throw new Error("账户权限已改变，请重新读取小记。");
  // Editors may mutate their local notes; callers must not share mutable arrays or objects.
  return structuredClone(values);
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

async function mutateCloudNote(action, value, revision, previous) {
  requireCollectionAccess();
  const identity = accessState().user.id;
  const id = typeof value === "string" ? value : value.id;
  const path = "/api/notes/" + encodeURIComponent(id);
  if (action === "delete") {
    requireNoteAction("delete", typeof value === "string" ? previous : value);
    return apiFetch(path, { method: "DELETE", body: JSON.stringify({ revision }) });
  }
  if (action !== "put") throw new Error("不支持的小记操作。");
  const storedAssets = value.assets.filter(asset => asset.id);
  const before = previous || (revision ? { id, assets: storedAssets } : null);
  requireNoteAction("put", before, value);
  const result = await apiFetch(path, { method: "PUT", body: uploadForm(value, revision) });
  requireCollectionAccess();
  if (identity !== accessState().user.id) throw new Error("登录账号已改变，请重新读取小记。");
  const saved = cloudRecord(result.note);
  saved.assets = saved.assets.map(asset => {
    const local = value.assets.find(item => item.path === asset.path);
    return local?.blob ? { ...asset, blob: local.blob } : asset;
  });
  Object.assign(value, saved);
  return value;
}

export async function cloudNoteAction(action, value, revision, previous) {
  if (action === "getAll") return loadCloudNotes();
  invalidateList();
  try { return await mutateCloudNote(action, value, revision, previous); }
  finally { invalidateList(); }
}

export async function downloadNoteAssets(note) {
  requireCollectionAccess();
  const identity = accessState().user.id;
  const assets = [];
  for (const asset of note.assets || []) {
    requireCollectionAccess();
    if (asset.blob) assets.push(asset);
    else {
      if (previewMode()) throw new Error("测试配图尚未保存到当前浏览器。");
      const response = await fetch(asset.url, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error("配图读取失败，请刷新权限后重试。");
      assets.push({ ...asset, blob: await response.blob() });
    }
    if (identity !== accessState().user?.id) throw new Error("登录账号已改变，请重新读取配图。");
  }
  requireCollectionAccess();
  return { ...note, assets };
}

export async function privateCloudCopy(note) {
  requireCollectionAccess();
  requireNoteAction("put", null, { ...note, published: false });
  const source = await downloadNoteAssets(note);
  const copy = {
    ...source, id: "draft:" + crypto.randomUUID(), revision: undefined, published: false,
    assets: source.assets.map(({ path, blob }) => ({ path, blob }))
  };
  return cloudNoteAction("put", copy);
}
