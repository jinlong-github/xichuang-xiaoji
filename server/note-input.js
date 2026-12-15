import {
  journalFields, parseJournalText, safeJournalPath
} from "../demo/journal-input.js";
import { boundedBody, reject, revision, statement, validateDomain } from "./http.js";
import { uploadedPhoto, attachThumbnail } from "./photos.js";

export function noteIdentifier(value) {
  if (!/^(?:draft:)?[\w-]{1,100}$/.test(value)) reject(400, "小记编号无效。");
  return value;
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

async function validateAssets(env, form, input, note, id) {
  const descriptors = input.assets || [];
  if (!Array.isArray(descriptors) || descriptors.length > 8) reject(400, "每篇最多 8 张照片。");
  const old = await statement(env.DB, "SELECT * FROM access_photos WHERE note_id=?", id).all();
  const rows = [];
  for (const item of descriptors) {
    if (!item || !safeJournalPath(item.path) || !note.photos.some(photo => photo.path === item.path)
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
  const note = validateDomain(() => parseJournalText(input));
  const fields = validateDomain(() => journalFields(input, note));
  const expected = revision(input.revision, true);
  const media = await validateAssets(env, form, input, note, id);
  return { id, note, fields, expected, path: input.path, published: input.published === true,
    revision: crypto.randomUUID(), ...media };
}
