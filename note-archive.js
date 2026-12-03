// ZIP with stored (uncompressed) UTF-8 entries. Photos and Markdown keep their original bytes.
import { safePath } from "./note-files.js";

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let result = index;
  for (let i = 0; i < 8; i++) {
    result = (result >>> 1) ^ ((result & 1) ? 0xedb88320 : 0);
  }
  return result >>> 0;
});

async function checksum(blob) {
  const chunkSize = 1024 * 1024;
  let crc = 0xffffffff;
  for (let start = 0; start < blob.size; start += chunkSize) {
    const bytes = new Uint8Array(await blob.slice(start, start + chunkSize).arrayBuffer());
    for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function header(size, signature, shorts, longs) {
  const view = new DataView(new ArrayBuffer(size));
  view.setUint32(0, signature, true);
  for (const [offset, value] of shorts) view.setUint16(offset, value, true);
  for (const [offset, value] of longs) view.setUint32(offset, value, true);
  return view.buffer;
}

function filesFor(notes) {
  const files = new Map();
  const roots = new Set(notes.filter(note => note.id.startsWith("folder:"))
    .flatMap(note => [note.path, ...note.assets.map(item => item.path)])
    .map(path => path.split("/")[0].toLowerCase()));
  let drafts = "drafts";
  while (roots.has(drafts)) drafts += "-";
  for (const note of notes) {
    const prefix = note.id.startsWith("folder:") ? "" : drafts + "/" + note.id.slice(6) + "/";
    const fileset = [{ path: note.path, blob: new Blob([note.source]) }, ...note.assets];
    for (const item of fileset) {
      if (!safePath(item.path)) throw new Error("文件名包含不支持的字符");
      files.set(prefix + item.path, item.blob);
    }
  }
  return files;
}

function planArchive(files) {
  if (files.size > 65535) throw new Error("文件数量超过 ZIP 的上限");
  const encoder = new TextEncoder();
  const entries = [];
  let bodySize = 0;
  let centralSize = 0;
  for (const [path, blob] of files) {
    const name = encoder.encode(path);
    entries.push({ name, blob, offset: bodySize });
    bodySize += 30 + name.length + blob.size;
    centralSize += 46 + name.length;
    if (name.length > 65535 || bodySize + centralSize >= 0xffffffff) {
      throw new Error("资料超过 ZIP 的上限");
    }
  }
  return { entries, bodySize, centralSize };
}

export async function archiveNotes(notes) {
  const { entries, bodySize, centralSize } = planArchive(filesFor(notes));
  const body = [];
  const directory = [];
  for (const { name, blob, offset } of entries) {
    const crc = await checksum(blob);
    const local = header(30, 0x04034b50,
      [[4, 20], [6, 0x800], [12, 33], [26, name.length]],
      [[14, crc], [18, blob.size], [22, blob.size]]);
    const central = header(46, 0x02014b50,
      [[4, 20], [6, 20], [8, 0x800], [14, 33], [28, name.length]],
      [[16, crc], [20, blob.size], [24, blob.size], [42, offset]]);
    body.push(local, name, blob);
    directory.push(central, name);
  }
  const end = header(22, 0x06054b50,
    [[8, entries.length], [10, entries.length]], [[12, centralSize], [16, bodySize]]);
  return new Blob([...body, ...directory, end], { type: "application/zip" });
}
