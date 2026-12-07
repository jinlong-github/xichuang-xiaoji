import { test } from "node:test";
import assert from "node:assert/strict";
import { gamePhotos, nextPhoto } from "../demo/photo-game-model.js";

test("出题只选有地点及可读照片的小记，揭晓保留来源 ID", () => {
  const picture = {path: "photos/lamp.jpg", alt: "纸灯巷口"};
  const notes = [
    {id: "morning.md", place: "纸灯巷口", photos: [picture, {path: "missing.jpg"}]},
    {id: "night.md", place: "南站", photos: [picture]},
    {id: "blank.md", place: " ", photos: [picture]}
  ];
  const url = path => path === picture.path ? "blob:demo" : "";
  assert.deepEqual(gamePhotos(notes, url), [
    {src: "blob:demo", place: "纸灯巷口", noteId: "morning.md"},
    {src: "blob:demo", place: "南站", noteId: "night.md"}
  ]);
});

test("照片轮换跳过刚才的一张，也支持零张和单张", () => {
  assert.equal(nextPhoto(0), -1);
  assert.equal(nextPhoto(1, 0), 0);
  assert.equal(nextPhoto(3, -1, () => 0.99), 2);
  for (const previous of [0, 1, 2]) {
    const choices = [0, 0.99].map(random => nextPhoto(3, previous, () => random));
    assert.deepEqual(choices, [0, 1, 2].filter(index => index !== previous));
  }
});
