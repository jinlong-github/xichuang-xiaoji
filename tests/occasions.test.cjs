"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
const loaded = require("../demo/occasions.js");
const api = loaded.validDay ? loaded : globalThis.Occasions;
const {validDay, countdown, gamePhotos, nextPhoto} = api;

test("上海跨午夜时，明天变成今天，设备时区不影响日期", () => {
  const before = new Date("2026-04-17T15:59:59.999Z");
  const after = new Date("2026-04-17T16:00:00.000Z");
  assert.deepEqual(countdown(4, 18, before), {days: 1, date: "2026-04-18"});
  assert.deepEqual(countdown(4, 18, after), {days: 0, date: "2026-04-18"});
  assert.deepEqual(countdown(4, 18, new Date("2026-04-17T09:00:00-07:00")),
    {days: 0, date: "2026-04-18"});
});

test("跨年按日历天数计算，已过的日期顺延一年", () => {
  const newYearsEve = new Date("2026-12-31T04:00:00Z");
  assert.deepEqual(countdown(1, 1, newYearsEve), {days: 1, date: "2027-01-01"});
  assert.deepEqual(countdown(12, 30, newYearsEve), {days: 364, date: "2027-12-30"});
});

test("闰日生日平年在 2 月 28 日，闰年恢复为 2 月 29 日", () => {
  const reference = day => new Date(day + "T04:00:00Z");
  assert.deepEqual(countdown(2, 29, reference("2027-02-28")), {days: 0, date: "2027-02-28"});
  assert.deepEqual(countdown(2, 29, reference("2028-02-28")), {days: 1, date: "2028-02-29"});
  assert.deepEqual(countdown(2, 29, reference("2028-02-29")), {days: 0, date: "2028-02-29"});
  assert.deepEqual(countdown(2, 29, reference("2027-03-01")), {days: 365, date: "2028-02-29"});
});

test("拒绝无效月日，允许设置未来的闰日", () => {
  assert.equal(validDay(2, 29), true);
  for (const [month, day] of [[2, 30], [4, 31], [13, 1], [0, 1], [1, 0], [1, 0.5]]) {
    assert.equal(validDay(month, day), false);
    assert.throws(() => countdown(month, day), RangeError);
  }
});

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
