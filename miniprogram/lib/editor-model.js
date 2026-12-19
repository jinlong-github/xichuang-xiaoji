const { createMarkdown, parseNote, pictureParts, resolveImagePath } = require("./shared/markdown");
const { beijingDay } = require("./shared/story-time");
const { memoryHeadings } = require("./shared/participants");

const newId = () => "draft:" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
function initial(note) {
  return { id: note?.id || newId(), path: note?.path || "", revision: note?.revision || null,
    raw: Boolean(note && !note.fields), title: note?.title || "", date: note?.date || beijingDay(),
    time: note?.time || "", place: note?.place || "", tags: note?.tags?.join("，") || "",
    mine: note?.fields?.mine || "", yours: note?.fields?.yours || "",
    body: note?.body || "", published: note?.published || false };
}
function relative(path, target) {
  const base = path.split("/").slice(0, -1);
  const parts = target.split("/");
  while (base.length && base[0] === parts[0]) { base.shift(); parts.shift(); }
  return "../".repeat(base.length) + parts.join("/");
}
function rawBody(fields, photos, path) {
  const keep = new Set(photos.map(photo => photo.path));
  const existing = new Set();
  const parts = pictureParts(fields.body);
  let body = "", start = 0;
  for (const part of parts) {
    body += fields.body.slice(start, part.start);
    const resolved = resolveImagePath(path, part.ref);
    if (!resolved || keep.has(resolved)) body += fields.body.slice(part.start, part.end);
    if (resolved) existing.add(resolved);
    start = part.end;
  }
  body += fields.body.slice(start);
  for (const photo of photos) {
    if (!existing.has(photo.path)) body += "\n\n![小记配图](" + relative(path, photo.path) + ")";
  }
  return body;
}
function payload(fields, photos) {
  if (!fields.title.trim()) throw Error("给这页回忆取个名字吧。");
  if (!fields.raw && !fields.mine.trim() && !fields.yours.trim()) {
    throw Error("至少写下一段回忆。");
  }
  const path = fields.path || fields.id.replace(":", "-") + ".md";
  const paragraphs = ["# " + fields.title];
  if (fields.mine) paragraphs.push("## " + memoryHeadings[0], fields.mine);
  if (fields.yours) paragraphs.push("## " + memoryHeadings[1], fields.yours);
  for (const photo of photos) paragraphs.push("![小记配图](" + relative(path, photo.path) + ")");
  const body = fields.raw ? rawBody(fields, photos, path) : paragraphs.join("\n\n");
  const source = createMarkdown({ ...fields, body });
  const note = parseNote(path, source);
  if (photos.some(photo => !note.photos.some(item => item.path === photo.path))) {
    throw Error("配图路径无效，请重新选择。");
  }
  return { path, source, fields: fields.raw ? null : { mine: fields.mine, yours: fields.yours },
    published: fields.published, revision: fields.revision,
    assets: photos.map(photo => ({ id: photo.upload?.id || photo.id })) };
}
module.exports = { initial, payload, relative };
