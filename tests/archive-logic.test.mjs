import test from "node:test";
import assert from "node:assert/strict";
import { crc32 } from "node:zlib";
import { archiveNotes } from "../demo/note-archive.js";

function album(assets) {
  return [{ id: "folder:a.md", path: "a.md", source: "记", assets }];
}

function measuredFile(path, size, reads) {
  const blob = new Blob(["photo"]);
  const markRead = () => {
    reads.push(path);
    return new Blob(["photo"]);
  };
  Object.defineProperties(blob, {
    size: { value: size },
    slice: { value: markRead },
    stream: { value: () => markRead().stream() },
  });
  return { path, blob };
}

test("a collection exceeding ZIP32 capacity is rejected before reading any photos", async () => {
  const reads = [];
  const files = [
    measuredFile("first.jpg", 200_000_000, reads),
    measuredFile("last.jpg", 4_200_000_000, reads),
  ];
  await assert.rejects(archiveNotes(album(files)), /ZIP 的上限/);
  assert.deepEqual(reads, []);
});

test("central directory space is counted before reading an almost full ZIP32", async () => {
  const reads = [];
  const files = [measuredFile("last.jpg", 0xffffffff - 120, reads)];
  await assert.rejects(archiveNotes(album(files)), /ZIP 的上限/);
  assert.deepEqual(reads, []);
});

test("a photo without Blob.stream is checked in slices and packed byte for byte", async () => {
  const bytes = Buffer.alloc(2 * 1024 * 1024 + 9);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
  const photo = new Blob([bytes]);
  const sizes = [];
  const getSlice = photo.slice.bind(photo);
  Object.defineProperties(photo, {
    stream: { value: undefined },
    slice: { value(start, end) {
      const slice = getSlice(start, end);
      sizes.push(slice.size);
      return slice;
    } },
  });
  const archive = await archiveNotes(album([{ path: "雪.jpg", blob: photo }]));
  const zip = Buffer.from(await archive.arrayBuffer());
  const end = zip.length - 22;
  const directory = zip.readUInt32LE(end + 16);
  const second = directory + 46 + zip.readUInt16LE(directory + 28);
  const local = zip.readUInt32LE(second + 42);
  const start = local + 30 + zip.readUInt16LE(local + 26);
  assert.deepEqual(sizes, [1024 * 1024, 1024 * 1024, 9]);
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  assert.equal(zip.readUInt16LE(end + 10), 2);
  assert.equal(zip.readUInt32LE(second), 0x02014b50);
  assert.equal(zip.readUInt32LE(local + 14), crc32(bytes));
  assert.equal(zip.readUInt32LE(second + 16), crc32(bytes));
  assert.deepEqual(zip.subarray(start, directory), bytes);
});
