// Generated from demo/markdown.js. Do not edit.
const dateFormat = /^\d{4}-\d{2}-\d{2}$/;
const imageTypes = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif"
};

function readScalar(value) {
  const text = value.trim();
  if (text.startsWith('"')) {
    try {
      return JSON.parse(text);
    } catch {
      throw new Error("双引号字段格式有误");
    }
  }
  if (text.startsWith("'")) {
    if (!/^'(?:[^']|'')*'$/.test(text)) throw new Error("单引号字段格式有误");
    return text.slice(1, -1).replace(/''/g, "'");
  }
  return text;
}

function readTags(value) {
  const text = value.trim();
  if (!text) return [];
  if (!text.startsWith("[")) return [readScalar(text)];
  if (!text.endsWith("]")) throw new Error("标签列表缺少 ]");
  const items = text.slice(1, -1).trim();
  if (!items) return [];
  const token = /\s*("(?:\\.|[^"\\])*"|'(?:[^']|'')*'|[^,'"][^,]*?)\s*(?:,|$)/gy;
  const tags = [];
  while (token.lastIndex < items.length) {
    const match = token.exec(items);
    if (!match) throw new Error("标签列表格式有误");
    tags.push(readScalar(match[1]));
  }
  return tags;
}

function readFields(lines) {
  const fields = { title: "", date: "", time: "", place: "", tags: [] };
  let inTagList = false;
  for (const line of lines) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const item = /^\s*-\s+(.+)$/.exec(line);
    if (inTagList && item) {
      fields.tags.push(readScalar(item[1]));
      continue;
    }
    const entry = /^([\w-]+):(?:\s+(.*)|\s*)$/.exec(line);
    inTagList = Boolean(entry && entry[1] === "tags" && !entry[2]?.trim());
    if (!entry || !Object.hasOwn(fields, entry[1])) continue;
    const value = entry[2] || "";
    fields[entry[1]] = entry[1] === "tags" ? readTags(value) : readScalar(value);
  }
  return fields;
}

function cleanLine(value, field) {
  if (typeof value !== "string" || /[\r\n\0]/.test(value)) {
    throw new Error(field + "须为单行文字");
  }
  return value.trim();
}

function metadata({ title, date, time = "", place = "", tags = [] }) {
  const cleanTitle = cleanLine(title, "标题");
  if (!cleanTitle) throw new Error("请填写标题");
  const day = cleanLine(date, "日期");
  const parsed = new Date(day + "T00:00:00Z");
  const isoDay = Number.isFinite(+parsed) ? parsed.toISOString().slice(0, 10) : "";
  if (!dateFormat.test(day) || day !== isoDay) {
    throw new Error("请填写有效日期，格式为 YYYY-MM-DD");
  }
  const clock = cleanLine(time, "时间");
  if (clock && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock)) {
    throw new Error("请填写有效时间，格式为 HH:mm（北京时间）");
  }
  const values = typeof tags === "string" ? tags.split(/[,，]/) : tags;
  if (!Array.isArray(values)) throw new Error("标签须为列表");
  const unique = new Set(values.map(value => cleanLine(value, "标签")).filter(Boolean));
  return { title: cleanTitle, date: day, ...(clock ? {time: clock} : {}),
    place: cleanLine(place, "地点"), tags: [...unique] };
}

function parseNote(path, markdown) {
  const normalized = markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const end = lines.findIndex((line, index) => index > 0 && line.trimEnd() === "---");
  if (lines[0].trimEnd() !== "---" || end < 0) throw new Error("缺少小记的 YAML 文件头");
  const info = metadata(readFields(lines.slice(1, end)));
  const body = lines.slice(end + 1).join("\n");
  return { id: path, ...info, body, source: markdown, photos: localPhotos(body, path) };
}

function createMarkdown({ title, date, time, place, tags, body }) {
  const info = metadata({ title, date, time, place, tags });
  if (typeof body !== "string" || !body.trim()) throw new Error("写一句正文再保存");
  const fields = ["---", "title: " + JSON.stringify(info.title)];
  fields.push("date: " + JSON.stringify(info.date));
  if (info.time) fields.push("time: " + JSON.stringify(info.time));
  if (info.place) fields.push("place: " + JSON.stringify(info.place));
  if (info.tags.length) fields.push("tags: " + JSON.stringify(info.tags));
  return [...fields, "---", "", body].join("\n") + (body.endsWith("\n") ? "" : "\n");
}

function findNotes(notes, query = "", extraFields) {
  const term = query.trim().toLocaleLowerCase();
  const visible = notes.filter(note => {
    const fields = [note.title, note.date, note.time || "", note.place, ...note.tags, note.body];
    if (term && extraFields) fields.push(...extraFields(note));
    return !term || fields.some(field => field.toLocaleLowerCase().includes(term));
  });
  return visible.sort((a, b) => b.date.localeCompare(a.date)
    || (b.time || "").localeCompare(a.time || "") || a.id.localeCompare(b.id));
}

function rasterType(path) {
  const ext = path.split(".").pop().toLowerCase();
  return Object.hasOwn(imageTypes, ext) ? imageTypes[ext] : null;
}

function resolveImagePath(notePath, reference) {
  let path;
  try {
    path = decodeURIComponent(reference);
  } catch {
    return null;
  }
  if (/^[\/]|[:\\\x00-\x1f\x7f?#]/.test(path) || !rasterType(path)) return null;
  const parts = notePath.split("/").slice(0, -1);
  for (const part of path.split("/")) {
    if (part === "..") {
      if (!parts.length) return null;
      parts.pop();
    } else if (part && part !== ".") {
      parts.push(part);
    }
  }
  return parts.join("/");
}

function barePhotoEnd(text, start) {
  let depth = 0;
  let end = start;
  for (; end < text.length && !/\s/.test(text[end]); end++) {
    const char = text[end];
    if (char === "\\" && /[()]/.test(text[end + 1])) end++;
    else if (char === "(") depth++;
    else if (char === ")") {
      if (!depth) break;
      depth--;
    }
  }
  return depth === 0 ? end : start;
}

function pictureParts(text) {
  const parts = [];
  const image = /!\[([^\]\n]*)\]\(\s*(?:<([^>\n]+)>|(?=[^\s<)]))/g;
  const tail = /\s*(?:(?:"[^"\n]*"|'[^'\n]*')\s*)?\)/y;
  let match;
  while ((match = image.exec(text))) {
    const start = image.lastIndex;
    const end = match[2] ? start : barePhotoEnd(text, start);
    const path = match[2] ?? text.slice(start, end);
    tail.lastIndex = end;
    if (!path || !tail.test(text)) continue;
    parts.push({
      start: match.index, end: tail.lastIndex, alt: match[1],
      ref: path.replace(/\\([()])/g, "$1")
    });
    image.lastIndex = tail.lastIndex;
  }
  return parts;
}

function localPhotos(body, path) {
  return pictureParts(body).flatMap(({ ref, alt }) => {
    const relative = resolveImagePath(path, ref);
    return relative ? [{ path: relative, alt }] : [];
  });
}

module.exports = {
  parseNote,
  createMarkdown,
  findNotes,
  rasterType,
  resolveImagePath,
  pictureParts
};
