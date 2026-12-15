import { parseNote } from "./markdown.js";

function fail(message) {
  throw Object.assign(new Error(message), { status: 400 });
}

export function safeJournalPath(value) {
  if (typeof value !== "string" || !value.length || value.length > 240) return false;
  return value.split("/").every(part => part && !part.startsWith(".")
    && !/[:\\\x00-\x1f\x7f?#]/.test(part));
}

export function parseJournalText(input) {
  if (!input || typeof input !== "object" || !safeJournalPath(input.path)
    || !/\.(?:md|markdown)$/i.test(input.path)) fail("小记文件名无效。");
  if (typeof input.source !== "string" || input.source.length > 100000) {
    fail("小记正文过长或格式无效。");
  }
  let note;
  try { note = parseNote(input.path, input.source); }
  catch (error) { fail(error.message); }
  if (note.title.length > 180 || note.place.length > 180 || note.tags.length > 32
    || note.tags.some(tag => tag.length > 80)) fail("标题、地点或标签过长。");
  if (input.published !== undefined && typeof input.published !== "boolean") {
    fail("请选择是否公开这篇小记。");
  }
  return note;
}

export function journalFields(input, note) {
  if (!input.fields) return null;
  if (typeof input.fields !== "object" || Array.isArray(input.fields)) fail("正文格式无效。");
  const { mine = "", yours = "" } = input.fields;
  if ([mine, yours].some(text => typeof text !== "string" || text.length > 100000)) {
    fail("两人的回忆格式无效或过长。");
  }
  const fields = { title: note.title, date: note.date, place: note.place, mine, yours };
  if (note.time) fields.time = note.time;
  return fields;
}
