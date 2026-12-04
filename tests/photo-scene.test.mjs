import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { worldArt } from "../demo/love-world-art.js";
import { decorCatalog } from "../demo/decor-catalog.js";

test("photo design assets are real WebP files, not screenshots of the interface", () => {
  for (const asset of ["couple-portrait", "room-photo", "pet-photo"]) {
    const bytes = readFileSync(new URL("../demo/assets/" + asset + ".webp", import.meta.url));
    assert.equal(bytes.subarray(0, 4).toString(), "RIFF");
    assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
  }
});

test("photographic room keeps each of the six saved decoration layers independently hidden", () => {
  assert.match(worldArt, /href="assets\/room-photo.webp"/);
  assert.match(worldArt, /class="world-room-shade"/);
  assert.match(worldArt, /class="world-lamp-halo"/);
  const layers = [...worldArt.matchAll(/data-world-decor="([^"]+)" hidden="" transform="/g)];
  assert.deepEqual(layers.map(layer => layer[1]).sort(), decorCatalog.map(item => item.id).sort());
});
