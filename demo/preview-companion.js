import { careKinds, feelings, signalResting } from "./companion-model.js";
import { petView, nextPet } from "./companion-model.js";
import { dayNumber, ritualView, nextRitual } from "./together-data.js";
import { fail, expectPreview, touch, otherSlot } from "./preview-records.js";

export function previewPet(data, method, body, slot, now) {
  const old = petView(data.pet);
  if (method === "PUT") {
    expectPreview(body.revision, old);
    if (!careKinds.includes(body.action)) fail(400, "无效的照顾动作。");
    if (now < old.readyAt) fail(429, "糖糖正在休息。");
    data.pet = touch(nextPet(old, body.action, slot, now), now);
  } else if (method !== "GET") fail(405, "开发预览不支持此操作。");
  return { pet: petView(data.pet), now };
}

export function previewRitual(data, method, body, now) {
  const day = dayNumber(now);
  const old = ritualView(data.ritual, day);
  if (method === "PUT") {
    expectPreview(body.revision, old);
    if (body.day !== old.day) fail(409, "日期已变化。");
    const value = nextRitual(old, body.kind);
    if (!value) fail(400, "话题类型无效。");
    data.ritual = touch(value, now);
  } else if (method !== "GET") fail(405, "开发预览不支持此操作。");
  return { ritual: ritualView(data.ritual, day) };
}

function signalView(value) {
  return value ? { kind: value.kind, sentAt: value.sentAt } : null;
}

export function previewSignal(data, method, body, slot, now) {
  const seat = slot === "longlong" ? 0 : 1;
  const own = data.signals[seat];
  if (method === "PUT") {
    expectPreview(body.revision, own);
    if (!feelings.includes(body.kind)) fail(400, "信号类型无效。");
    if (signalResting(own, now)) fail(429, "稍后再发送心动信号。");
    data.signals[seat] = touch({ kind: body.kind, sentAt: now, to: otherSlot(slot) }, now);
  } else if (method !== "GET") fail(405, "开发预览不支持此操作。");
  return { signal: { ready: true, sent: signalView(data.signals[seat]),
    received: signalView(data.signals[1 - seat]), revision: data.signals[seat]?.revision ?? null,
    now } };
}
