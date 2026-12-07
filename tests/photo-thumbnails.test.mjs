import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { call, claim, fixture, member, request, write } from "./access-fixtures.mjs";
import { handleApi } from "../server/router.js";
import { validThumbnail, webpDimensions } from "../demo/photo-variant.js";

const original = readFileSync(new URL("../artwork/entrance-cinematic.png", import.meta.url));
const thumbnail = readFileSync(new URL("../demo/assets/pet-photo.webp", import.meta.url));
const descriptor = { path: "photos/together.png", field: "picture", thumbField: "preview" };
const files = () => ({ picture: new Blob([original], { type: "image/png" }),
  preview: new Blob([thumbnail], { type: "image/webp" }) });

async function ready() {
  const env = fixture();
  await claim(env);
  await member(env, "longlong");
  await member(env, "jingjing");
  return env;
}

test("WebP derivative metadata rejects oversized and non-WebP frames", () => {
  assert.ok(validThumbnail(thumbnail));
  assert.ok(webpDimensions(thumbnail).width <= 640);
  assert.equal(validThumbnail(original), false);
  const big = readFileSync(new URL("../demo/assets/entrance-cinematic.webp", import.meta.url));
  assert.equal(validThumbnail(big), false);
  assert.equal(validThumbnail(thumbnail.subarray(0, 24)), false);
});

test("derivatives share original authorization, keep bytes and follow deletion", async () => {
  const env = await ready();
  const result = await write(env, { assets: [descriptor], files: files() });
  assert.equal(result.status, 201);
  const note = result.body.note, asset = note.assets[0];
  assert.equal(asset.thumbnailSize, thumbnail.length);
  assert.equal(env.objects.size, 2);
  const read = (url, user, method = "GET") => handleApi(request(url, { user, method }), env);
  assert.equal((await read(asset.thumbnail)).status, 404);
  const raw = await read(asset.url, "jingjing");
  assert.deepEqual(Buffer.from(await raw.arrayBuffer()), original);
  const small = await read(asset.thumbnail, "jingjing");
  assert.equal(small.headers.get("Cache-Control"), "private, no-store");
  assert.equal(small.headers.get("Content-Type"), "image/webp");
  assert.deepEqual(Buffer.from(await small.arrayBuffer()), thumbnail);
  const head = await read(asset.thumbnail, "jingjing", "HEAD");
  assert.equal(head.headers.get("Content-Length"), String(thumbnail.length));
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  const edited = await write(env, { revision: note.revision, published: true,
    assets: [{ id: asset.id, path: asset.path }] });
  assert.equal(edited.status, 200);
  assert.equal((await read(asset.thumbnail)).status, 200);
  assert.equal(edited.body.note.assets[0].thumbnail, asset.thumbnail);
  const removed = await call(env, "/api/notes/" + note.id, {
    user: "longlong", method: "DELETE", body: { revision: edited.body.note.revision }
  });
  assert.equal(removed.status, 200);
  assert.equal(env.objects.size, 0);
  assert.equal((await read(asset.thumbnail, "jingjing")).status, 404);
});

test("thumbnail upload and transaction failures clean both object keys", async () => {
  const env = await ready();
  const put = env.BUCKET.put.bind(env.BUCKET);
  env.BUCKET.put = async (key, ...args) => {
    if (key.endsWith(".thumb.webp")) throw Error("storage unavailable");
    return put(key, ...args);
  };
  assert.equal((await write(env, { assets: [descriptor], files: files() })).status, 500);
  assert.equal(env.objects.size, 0);
  env.BUCKET.put = put;
  env.DB.beforeBatch = () => {
    env.DB.database.prepare("UPDATE access_permissions SET mask=0 WHERE slot=?").run("longlong");
  };
  assert.equal((await write(env, { assets: [descriptor], files: files() })).status, 403);
  assert.equal(env.objects.size, 0);
  assert.equal((await call(env, "/api/notes", { user: "admin" })).body.notes.length, 0);
});
