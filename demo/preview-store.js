import { migrateDateState } from "./preview-date-migration.js";

// A separate, browser-only sandbox. Never use the old journal DB or server data.
const databaseName = "xichuang-development-preview-v1";

export function emptyPreview() {
  return { notes: [], wishes: [], letters: [],
    decor: { earned: [], equipped: [], revision: null }, pet: null, ritual: null,
    plans: { value: { items: [] }, revision: null }, moods: [null, null],
    dates: { value: { items: [] }, revision: null },
    signals: [null, null], games: { gomoku: null, junqi: null } };
}

function upgrade(request, version) {
  if (version === 0) {
    request.result.createObjectStore("sandbox");
    return;
  }
  const store = request.transaction.objectStore("sandbox");
  const read = store.get("state");
  read.onsuccess = () => {
    if (read.result) store.put(migrateDateState(read.result), "state");
  };
}

function openPreview() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error("浏览器无法保存开发数据，请启用 IndexedDB。"));
      return;
    }
    const request = indexedDB.open(databaseName, 2);
    request.onupgradeneeded = event => upgrade(request, event.oldVersion);
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

function transact(db, write, operation) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sandbox", write ? "readwrite" : "readonly");
    const store = tx.objectStore("sandbox");
    const request = store.get("state");
    let result, failure;
    request.onsuccess = () => {
      try {
        const data = request.result || emptyPreview();
        result = operation(data);
        if (write) store.put(data, "state");
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error("开发数据保存失败。"));
    tx.onerror = () => reject(failure || tx.error || new Error("开发数据读取失败。"));
  });
}

export async function previewTransaction(write, operation) {
  const db = await openPreview();
  try { return await transact(db, write, operation); }
  finally { db.close(); }
}

export function resetPreviewData(data) {
  const dates = data.dates.value.items.filter(item => item.kind === "anniversary");
  Object.assign(data, emptyPreview());
  if (dates.length) data.dates = { value: { items: dates }, revision: crypto.randomUUID() };
}

export function resetPreview() {
  return previewTransaction(true, resetPreviewData);
}
