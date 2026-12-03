import { encounterAt } from "./participants.js";

// Elapsed minutes after the encounter; also read by the Python offline builder.
const storyOffsets = Object.freeze({
  "hello": 0,
  "closer": 1370,
  "first-date": 3970,
  "together": 6890,
  "rain": 8240,
  "tea": 8280,
  "train": 9600,
  "strawberry": 11290,
  "room": 11440
});
const beijingOffset = 8 * 60 * 60 * 1000;

export function storyMoment(id, start = encounterAt) {
  if (!Object.hasOwn(storyOffsets, id)) throw new RangeError("未知的示例时刻：" + id);
  const instant = Date.parse(start) + storyOffsets[id] * 60000;
  const civil = new Date(instant + beijingOffset).toISOString();
  const date = civil.slice(0, 10);
  const time = civil.slice(11, 16);
  return {date, time, occurredAt: date + "T" + time + ":00+08:00"};
}

export function beijingDay(instant = new Date()) {
  return new Date(+instant + beijingOffset).toISOString().slice(0, 10);
}

export const encounterAnniversary = {
  name: "相遇纪念日", month: Number(encounterAt.slice(5, 7)), day: Number(encounterAt.slice(8, 10))
};
