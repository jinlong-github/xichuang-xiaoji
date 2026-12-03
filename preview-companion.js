import { fail, expectPreview, touch, otherSlot } from "./preview-records.js";

function petView(value) {
  const pet = value || { count: 0, last: null, lastAt: 0, by: null, revision: null };
  const level = pet.count >= 20 ? 4 : pet.count >= 10 ? 3 : pet.count >= 3 ? 2 : 1;
  return { ...pet, readyAt: pet.lastAt + 15000, level };
}

export function previewPet(data, method, body, slot, now) {
  const old = petView(data.pet);
  if (method === "PUT") {
    expectPreview(body.revision, old);
    if (!["feed", "pet", "play"].includes(body.action)) fail(400, "无效的照顾动作。");
    if (now < old.readyAt) fail(429, "小兔正在休息。");
    data.pet = touch({ count: Math.min(old.count + 1, 999999), last: body.action,
      by: slot, lastAt: now }, now);
  } else if (method !== "GET") fail(405, "开发预览不支持此操作。");
  return { pet: petView(data.pet), now };
}

function ritualView(value, now) {
  const day = Math.floor((now + 28800000) / 86400000);
  return value?.day === day ? value : { day, question: 0, date: 0,
    revision: value?.revision ?? null };
}

export function previewRitual(data, method, body, now) {
  const old = ritualView(data.ritual, now);
  if (method === "PUT") {
    expectPreview(body.revision, old);
    if (body.day !== old.day) fail(409, "日期已变化。");
    if (!["question", "date"].includes(body.kind)) fail(400, "话题类型无效。");
    const value = { ...old, [body.kind]: (old[body.kind] + 1) % 14 };
    data.ritual = touch(value, now);
  } else if (method !== "GET") fail(405, "开发预览不支持此操作。");
  return { ritual: ritualView(data.ritual, now) };
}

function signalView(value) {
  return value ? { kind: value.kind, sentAt: value.sentAt } : null;
}

export function previewSignal(data, method, body, slot, now) {
  const seat = slot === "longlong" ? 0 : 1;
  const own = data.signals[seat];
  if (method === "PUT") {
    expectPreview(body.revision, own);
    if (!["miss", "hug", "kiss", "goodnight"].includes(body.kind)) fail(400, "信号类型无效。");
    if (own && now < own.sentAt + 8000) fail(429, "稍后再发送心动信号。");
    data.signals[seat] = touch({ kind: body.kind, sentAt: now, to: otherSlot(slot) }, now);
  } else if (method !== "GET") fail(405, "开发预览不支持此操作。");
  return { signal: { ready: true, sent: signalView(data.signals[seat]),
    received: signalView(data.signals[1 - seat]), revision: data.signals[seat]?.revision ?? null,
    now } };
}
