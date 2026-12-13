import { parseNote } from "./markdown.js";
import { makeThumbnail } from "./thumbnail.js";
import { orderedAssets } from "./gallery-model.js";
import { previewMode, previewSlot } from "./preview-mode.js";
import { accessState, apiFetch } from "./access.js";
import { requireCollectionAccess, requireNoteAction } from "./journal-permissions.js";

function cloudRecord(record) {
  const parsed = parseNote(record.path, record.source);
  const note = { ...parsed, ...record, assets: record.assets || [] };
  note.assets = orderedAssets(note);
  return note;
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

async function readPages(scope) {
  const notes = new Map(), visited = new Set();
  let cursor;
  do {
    const path = "/api/notes" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : "");
    const result = await apiFetch(path, { headers: { "X-Journal-Format": "compact" } });
    if (!sameScope(scope, readScope())) throw new Error("账户权限已改变，请重新读取小记。");
    for (const note of result.notes) notes.set(note.id, cloudRecord(note));
    cursor = result.nextCursor;
    if (cursor && (typeof cursor !== "string" || visited.has(cursor))) {
      throw new Error("小记分页响应无效。");
    }
    visited.add(cursor);
  } while (cursor);
  return [...notes.values()];
}

function startList(scope) {
  const entry = { scope };
  entry.promise = readPages(scope).finally(() => {
    if (pendingList === entry) pendingList = undefined;
  });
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

async function uploadForm(note, revision, progress) {
  const form = new FormData();
  const assets = [];
  let budget = 18 * 1024 * 1024 - note.assets.reduce((sum, asset) =>
    sum + (asset.id && revision !== undefined ? 0 : asset.blob?.size || 0), 0);
  for (const [index, asset] of note.assets.entries()) {
    if (asset.id && revision !== undefined) {
      assets.push({ path: asset.path, id: asset.id });
      continue;
    }
    if (!asset.blob) throw new Error("配图尚未加载，请重新选择照片。");
    const field = "file" + index;
    form.append(field, asset.blob, asset.path.split("/").pop());
    const descriptor = { path: asset.path, field };
    progress?.(index, note.assets.length);
    const thumbnail = budget > 0 ? await makeThumbnail(asset.blob) : null;
    if (thumbnail && thumbnail.size <= budget) {
      descriptor.thumbField = "thumb" + index;
      form.append(descriptor.thumbField, thumbnail, "preview.webp");
      budget -= thumbnail.size;
    }
    assets.push(descriptor);
  }
  const payload = {
    path: note.path, source: note.source, fields: note.fields,
    published: Boolean(note.published), revision, assets
  };
  form.append("note", JSON.stringify(payload));
  return form;
}

async function mutateCloudNote(action, value, revision, previous, progress) {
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
  const scope = readScope();
  const body = await uploadForm(value, revision, progress);
  if (!sameScope(scope, readScope())) throw new Error("账户权限已改变，请重新提交小记。");
  requireNoteAction("put", before, value);
  progress?.(value.assets.length, value.assets.length);
  const signal = AbortSignal.timeout(value.assets.length ? 120000 : 15000);
  const result = await apiFetch(path, { method: "PUT", body, signal });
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

export async function cloudNoteAction(action, value, revision, previous, progress) {
  if (action === "getAll") return loadCloudNotes();
  invalidateList();
  try { return await mutateCloudNote(action, value, revision, previous, progress); }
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
