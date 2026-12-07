// A separate, browser-only sandbox. Never use the old journal DB or server data.
const databaseName = "xichuang-development-preview-v1";

export function emptyPreview() {
  return { notes: [], wishes: [], letters: [], anniversary: { value: null, revision: null },
    decor: { earned: [], equipped: [], revision: null }, pet: null, ritual: null,
    plans: { value: { items: [] }, revision: null }, moods: [null, null],
    dates: { value: { items: [] }, revision: null },
    signals: [null, null], games: { gomoku: null, junqi: null } };
}

function openPreview() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error("浏览器无法保存开发数据，请启用 IndexedDB。"));
      return;
    }
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("sandbox");
    request.onsuccess = () => resolve(request.result);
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

export function resetPreview() {
  return previewTransaction(true, data => Object.assign(data, emptyPreview()));
}
