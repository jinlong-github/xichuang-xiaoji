import { migrateDateState } from "./preview-date-migration.js";

// A separate, browser-only sandbox. Never use the old journal DB or server data.
const databaseName = "xichuang-development-preview-v1";

export function emptyPreview() {
  return { notes: [], wishes: [], letters: [],
    decor: { earned: [], equipped: [], revision: null }, pet: null, ritual: null,
    plans: { value: { items: [] }, revision: null }, moods: [null, null],
    dates: { value: { items: [] }, revision: null },
    signals: [null, null], games: { gomoku: null, junqi: null }, answers: {} };
}

// v3 separates photo-bearing memories from the small shared-room state.
// A date migration is still required when opening a v1 sandbox directly.
function splitState(data) {
  const state = { ...data };
  delete state.notes;
  delete state.answers;
  delete state.memoryCount;
  return { notes: data.notes, state };
}

function upgrade(request, version) {
  if (version === 0) {
    request.result.createObjectStore("sandbox");
    return;
  }
  const store = request.transaction.objectStore("sandbox");
  const read = store.get("state");
  read.onsuccess = () => {
    if (!read.result) return;
    const { notes, state } = splitState(version === 1 ?
      migrateDateState(read.result) : read.result);
    store.put(state, "state");
    store.put(notes || [], "notes");
    store.put((notes || []).length, "note-count");
  };
}

function openPreview() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error("浏览器无法保存开发数据，请启用 IndexedDB。"));
      return;
    }
    let blocked = false;
    const request = indexedDB.open(databaseName, 3);
    request.onupgradeneeded = event => upgrade(request, event.oldVersion);
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("请关闭仍在使用旧版本的其他标签页后重试。"));
    };
  });
}

function savePartition(store, scope, data) {
  if (scope === "notes" || scope === "reset") {
    store.put(data.notes, "notes");
    store.put(data.notes.length, "note-count");
  }
  if (scope === "answers" || scope === "reset") store.put(data.answers || {}, "answers");
  if (scope !== "notes" && scope !== "answers") {
    const { state } = splitState(data);
    store.put(state, "state");
  }
}

function readPartition(store, scope, complete) {
  const keys = scope === "notes" ? ["notes"] :
    scope === "decor" ? ["state", "note-count"] :
      scope === "answers" ? ["state", "answers"] : ["state"];
  const values = {};
  let pending = keys.length;
  for (const key of keys) {
    const read = store.get(key);
    read.onsuccess = () => {
      values[key] = read.result;
      if (--pending) return;
      if (scope === "notes") complete({ notes: values.notes || [] });
      else {
        const data = values.state || splitState(emptyPreview()).state;
        if (scope === "decor") data.memoryCount = values["note-count"] || 0;
        if (scope === "answers") data.answers = values.answers || {};
        complete(data);
      }
    };
  }
}

function transact(db, write, operation, scope) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sandbox", write ? "readwrite" : "readonly");
    const store = tx.objectStore("sandbox");
    let result, failure;
    readPartition(store, scope, data => {
      try {
        result = operation(data);
        if (write) savePartition(store, scope, data);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    });
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error("开发数据保存失败。"));
    tx.onerror = () => reject(failure || tx.error || new Error("开发数据读取失败。"));
  });
}

export async function previewTransaction(write, operation, scope = "state") {
  const db = await openPreview();
  try { return await transact(db, write, operation, scope); }
  finally { db.close(); }
}

export function resetPreviewData(data) {
  const dates = data.dates.value.items.filter(item => item.kind === "anniversary");
  Object.assign(data, emptyPreview());
  if (dates.length) data.dates = { value: { items: dates }, revision: crypto.randomUUID() };
}

export function resetPreview() {
  return previewTransaction(true, resetPreviewData, "reset");
}
