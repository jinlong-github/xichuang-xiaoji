import { parseNote } from "../demo/markdown.js";
import { boundedBody, reject, revision, statement } from "./http.js";
import { uploadedPhoto, attachThumbnail } from "./photos.js";

export function noteIdentifier(value) {
  if (!/^(?:draft:)?[\w-]{1,100}$/.test(value)) reject(400, "小记编号无效。");
  return value;
}

function safePath(value) {
  if (typeof value !== "string" || !value.length || value.length > 240) return false;
  return value.split("/").every(part => part && !part.startsWith(".")
    && !/[:\\\x00-\x1f\x7f?#]/.test(part));
}

async function readForm(request) {
  const type = request.headers.get("Content-Type") || "";
  if (!type.startsWith("multipart/form-data;")) reject(415, "请使用照片表单提交小记。");
  const bytes = await boundedBody(request, 20 * 1024 * 1024);
  try {
    const form = await new Response(bytes, { headers: { "Content-Type": type } }).formData();
    const source = form.get("note");
    if (typeof source !== "string" || source.length > 300000) throw new Error();
    return { form, input: JSON.parse(source) };
  } catch {
    reject(400, "小记表单格式有误。");
  }
}

function validateText(input) {
  if (!input || typeof input !== "object" || !safePath(input.path)
    || !/\.(?:md|markdown)$/i.test(input.path)) reject(400, "小记文件名无效。");
  if (typeof input.source !== "string" || input.source.length > 100000) {
    reject(400, "小记正文过长或格式无效。");
  }
  let note;
  try { note = parseNote(input.path, input.source); }
  catch (error) { reject(400, error.message); }
  if (note.title.length > 180 || note.place.length > 180 || note.tags.length > 32
    || note.tags.some(tag => tag.length > 80)) reject(400, "标题、地点或标签过长。");
  if (input.published !== undefined && typeof input.published !== "boolean") {
    reject(400, "请选择是否公开这篇小记。");
  }
  return note;
}

function validateFields(input, note) {
  if (!input.fields) return null;
  if (typeof input.fields !== "object" || Array.isArray(input.fields)) reject(400, "正文格式无效。");
  const { mine = "", yours = "" } = input.fields;
  if ([mine, yours].some(text => typeof text !== "string" || text.length > 100000)) {
    reject(400, "两人的回忆格式无效或过长。");
  }
  const fields = { title: note.title, date: note.date, place: note.place, mine, yours };
  if (note.time) fields.time = note.time;
  return fields;
}

async function validateAssets(env, form, input, note, id) {
  const descriptors = input.assets || [];
  if (!Array.isArray(descriptors) || descriptors.length > 8) reject(400, "每篇最多 8 张照片。");
  const old = await statement(env.DB, "SELECT * FROM access_photos WHERE note_id=?", id).all();
  const rows = [];
  for (const item of descriptors) {
    if (!item || !safePath(item.path) || !note.photos.some(photo => photo.path === item.path)
      || rows.some(row => row.path === item.path)) reject(400, "照片路径无效或重复。");
    if (typeof item.field === "string" && !item.id) {
      if (!/^[\w-]{1,50}$/.test(item.field)) reject(400, "照片字段无效。");
      const row = await uploadedPhoto(form.get(item.field), item.path, id);
      if (item.thumbField !== undefined) {
        if (typeof item.thumbField !== "string" || !/^[\w-]{1,50}$/.test(item.thumbField)) {
          reject(400, "缩略图字段无效。");
        }
        await attachThumbnail(row, form.get(item.thumbField));
      }
      rows.push(row);
    } else {
      const existing = old.results.find(row => row.id === item.id && row.path === item.path);
      if (!existing || item.field || item.thumbField) reject(403, "不能使用其他小记的照片。");
      rows.push(existing);
    }
  }
  return { rows, previous: old.results };
}

export async function noteInput(request, env, id) {
  const { form, input } = await readForm(request);
  const note = validateText(input);
  const fields = validateFields(input, note);
  const expected = revision(input.revision, true);
  const media = await validateAssets(env, form, input, note, id);
  return { id, note, fields, expected, path: input.path, published: input.published === true,
    revision: crypto.randomUUID(), ...media };
}
