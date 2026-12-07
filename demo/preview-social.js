import { availableDecor, knownDecor } from "./decor-catalog.js";
import { expectPreview, previewText, fail, touch } from "./preview-records.js";
import { replacePreview, otherSlot } from "./preview-records.js";

function wishValue(body, slot, now) {
  return { id: crypto.randomUUID(), title: previewText(body.title, 120),
    detail: previewText(body.detail ?? "", 600, false), createdAt: now, createdBy: slot,
    done: false, completedAt: null };
}

function changeWish(old, body, now) {
  const value = { ...old };
  if (Object.hasOwn(body, "title")) value.title = previewText(body.title, 120);
  if (Object.hasOwn(body, "detail")) value.detail = previewText(body.detail, 600, false);
  if (Object.hasOwn(body, "done")) {
    if (typeof body.done !== "boolean") fail(400, "完成状态无效。");
    if (body.done !== old.done) value.completedAt = body.done ? now : null;
    value.done = body.done;
  }
  return touch(value, now);
}

export function previewWishes(data, id, method, body, slot, now) {
  if (!id && method === "GET") return { wishes: data.wishes };
  if (!id && method === "POST") {
    if (data.wishes.length >= 200) fail(409, "愿望数量已达上限。");
    const wish = touch(wishValue(body, slot, now), now);
    data.wishes.unshift(wish);
    return { wish };
  }
  const old = data.wishes.find(item => item.id === id);
  if (!old) fail(409, "愿望已变化。");
  expectPreview(body.revision, old);
  if (method === "PATCH") {
    const wish = changeWish(old, body, now);
    data.wishes = replacePreview(data.wishes, wish);
    return { wish };
  }
  if (method === "DELETE") {
    data.wishes = data.wishes.filter(item => item.id !== id);
    return { deleted: id };
  }
  fail(405, "开发预览不支持此操作。");
}

function letterView(value, slot) {
  return { ...value, direction: value.from === slot ? "sent" : "received" };
}

export function previewLetters(data, id, method, body, slot, now) {
  if (!id && method === "GET") return { letters: data.letters.map(item => letterView(item, slot)) };
  if (!id && method === "POST") {
    if (data.letters.length >= 500) fail(409, "情书数量已达上限。");
    if (body.replyTo !== undefined && (typeof body.replyTo !== "string" ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(body.replyTo))) {
      fail(400, "回信对象无效。");
    }
    const reply = body.replyTo === undefined ? null :
      data.letters.find(item => item.id === body.replyTo && item.to === slot);
    if (body.replyTo !== undefined && !reply) fail(409, "原信已撤回，请重新确认收件人。");
    const letter = touch({ id: crypto.randomUUID(), title: previewText(body.title, 120),
      message: previewText(body.message, 2000), from: slot, to: otherSlot(slot),
      createdAt: now, readAt: null, ...(reply ? { replyTo: reply.id } : {}) }, now);
    data.letters.unshift(letter);
    return { letter: letterView(letter, slot) };
  }
  if (method === "PATCH") return previewRead(data, id, body, slot, now);
  const old = data.letters.find(item => item.id === id && item.from === slot);
  if (!old) fail(404, "未找到可撤回的情书。");
  expectPreview(body.revision, old);
  if (method !== "DELETE") fail(405, "开发预览不支持此操作。");
  data.letters = data.letters.filter(item => item.id !== id);
  return { deleted: id };
}

function previewRead(data, id, body, slot, now) {
  const old = data.letters.find(item => item.id === id && item.to === slot);
  if (!old) fail(404, "未找到可确认已读的情书。");
  if (body.action !== "read") fail(400, "请选择有效的信箱操作。");
  if (old.readAt) return { letter: letterView(old, slot) };
  expectPreview(body.revision, old);
  const letter = { ...touch({ ...old, readAt: now }, now), updatedAt: old.updatedAt };
  data.letters = data.letters.map(item => item.id === id ? letter : item);
  return { letter: letterView(letter, slot) };
}

export function previewDecor(data, method, body, now) {
  const memories = data.memoryCount ?? data.notes.length;
  const progress = { memories, wishes: data.wishes.filter(w => w.done).length };
  const old = data.decor;
  const available = availableDecor(progress, old.earned);
  if (method === "PUT") {
    expectPreview(body.revision, old);
    const equipped = knownDecor(body.equipped);
    if (!Array.isArray(body.equipped) || equipped.length !== body.equipped.length) {
      fail(400, "装饰编号无效。");
    }
    if (equipped.some(id => !available.includes(id))) fail(409, "装饰尚未解锁。");
    data.decor = touch({ equipped, earned: knownDecor([...old.earned, ...equipped]) }, now);
  } else if (method !== "GET") fail(405, "开发预览不支持此操作。");
  return { decor: { ...data.decor, progress,
    available: availableDecor(progress, data.decor.earned) } };
}
