import { parseNote, pictureParts, rasterType, resolveImagePath } from "./markdown.js";

export function safePath(path) {
  return path.split("/").every((part) =>
    part && part !== "." && part !== ".." && !/[:\\\x00-\x1f\x7f]/.test(part)
  );
}

function filePath(file) {
  const path = file.webkitRelativePath;
  return path ? path.split("/").slice(1).join("/") : file.name;
}

function assetRefs(path, note, entries) {
  const result = new Map();
  for (const { ref } of pictureParts(note.body)) {
    const resolved = resolveImagePath(path, ref);
    const file = entries.get(resolved);
    if (!file || result.has(resolved)) continue;
    const type = rasterType(resolved);
    if (file.type && file.type !== type && file.type !== "application/octet-stream") continue;
    result.set(resolved, { path: resolved, blob: file.slice(0, file.size, type) });
  }
  return Array.from(result.values());
}

export async function readFolder(files) {
  const entries = new Map();
  for (const file of files) {
    const path = filePath(file);
    if (!path.split("/").some(part => part.startsWith(".")) && safePath(path)) {
      entries.set(path, file);
    }
  }
  const notes = [];
  const errors = [];
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  for (const [path, file] of entries) {
    if (!/\.(?:md|markdown)$/i.test(path)) continue;
    try {
      const source = decoder.decode(await file.arrayBuffer());
      const data = parseNote(path, source);
      const assets = assetRefs(path, data, entries);
      notes.push({ ...data, id: "folder:" + path, path, source, assets });
    } catch (error) {
      errors.push(path + "（" + error.message + "）");
    }
  }
  return { notes, errors };
}

export function openDrafts() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("xichuang-journal-demo", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("notes", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function draftAction(action, value, revision) {
  const db = await openDrafts();
  try {
    return await new Promise((resolve, reject) => {
      const mode = action === "getAll" ? "readonly" : "readwrite";
      const transaction = db.transaction("notes", mode);
      const table = transaction.objectStore("notes");
      let request, conflict;
      if (action === "getAll") {
        request = table.getAll();
      } else if (revision === undefined) {
        request = table.add(value);
      } else {
        const check = table.get(action === "delete" ? value : value.id);
        check.onsuccess = () => {
          if (check.result?.revision !== revision) {
            conflict = new Error("这篇小记已更新或已删除，请重新打开后编辑。");
            transaction.abort();
            return;
          }
          request = action === "delete" ? table.delete(value) : table.put(value);
        };
      }
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(conflict || transaction.error || new Error("存储已中断"));
    });
  } finally {
    db.close();
  }
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
