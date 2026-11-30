import { parseNote, rasterType } from "./markdown.js";

export function safePath(path) {
  return path.split("/").every((part) =>
    part && part !== "." && part !== ".." && !/[:\\\x00-\x1f\x7f]/.test(part)
  );
}

function filePath(file) {
  const path = file.webkitRelativePath;
  return path ? path.split("/").slice(1).join("/") : file.name;
}

function availableFiles(files, errors) {
  const entries = new Map();
  for (const file of files) {
    const path = filePath(file);
    if (!safePath(path) || path.split("/").some(part => part.startsWith("."))) continue;
    if (entries.has(path)) {
      if (entries.get(path)) errors.push(path + "（存在同名文件，请改名或打开资料目录）");
      entries.set(path, null);
    } else {
      entries.set(path, file);
    }
  }
  return entries;
}

function loosePhotos(notes, entries, errors) {
  // A file picker exposes basenames only. Bind only one source to one distinct reference.
  const paths = new Map();
  for (const note of notes) {
    for (const { path } of note.photos) {
      if (path.split("/").some(part => part.startsWith("."))) continue;
      const name = path.split("/").pop();
      if (!paths.has(name)) paths.set(name, new Set());
      paths.get(name).add(path);
    }
  }
  const photos = new Map();
  for (const [name, targets] of paths) {
    const source = entries.get(name);
    if (!source) continue;
    if (targets.size === 1) photos.set([...targets][0], source);
    else errors.push(name + "（不同路径用了同名配图，请打开资料目录）");
  }
  return photos;
}

export function localPhotoBlob(file, path = file?.name) {
  if (!file) return null;
  const type = rasterType(path);
  if (!type) return null;
  if (file.type && file.type !== type && file.type !== "application/octet-stream") return null;
  return file.type === type ? file : file.slice(0, file.size, type);
}

function attachPhotos(notes, photos) {
  const assets = new Map();
  for (const note of notes) {
    note.assets = [];
    for (const path of new Set(note.photos.map(photo => photo.path))) {
      if (!assets.has(path)) assets.set(path, localPhotoBlob(photos.get(path), path));
      const blob = assets.get(path);
      if (blob) note.assets.push({ path, blob });
    }
  }
}

export async function readFolder(files, loose = false) {
  const notes = [];
  const errors = [];
  const entries = availableFiles(files, errors);
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  for (const [path, file] of entries) {
    if (!file || !/\.(?:md|markdown)$/i.test(path)) continue;
    try {
      const source = decoder.decode(await file.arrayBuffer());
      const data = parseNote(path, source);
      notes.push({ ...data, id: "folder:" + path, path });
    } catch (error) {
      errors.push(path + "（" + error.message + "）");
    }
  }
  const photos = loose ? loosePhotos(notes, entries, errors) : entries;
  attachPhotos(notes, photos);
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
