import { createMarkdown, findNotes, parseNote, rasterType } from "./markdown.js";
import { download, draftAction, readFolder } from "./note-files.js";
import { archiveNotes } from "./note-archive.js";
import { action, drawBody, element, makeDesk, makeForm } from "./journal-view.js";

function localDay() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(n => String(n).padStart(2, "0")).join("-");
}

function message(state, text) {
  state.ui.status.textContent = text;
}

function sourceDownload(note) {
  const file = note.path.split("/").pop();
  download(new Blob([note.source], { type: "text/markdown;charset=utf-8" }), file);
}

function localId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
}

function readDraft(form, previous) {
  const input = new FormData(form);
  const text = key => String(input.get(key) || "").trim();
  const fields = Object.fromEntries(["title", "date", "place", "mine", "yours"].map(key =>
    [key, text(key)]));
  const tags = text("tags").split(/[,，]/).map(tag => tag.trim()).filter(Boolean);
  if (!fields.mine && !fields.yours) throw new Error("请至少写下一段回忆");
  const paragraphs = ["# " + fields.title];
  if (fields.mine) paragraphs.push("## 我记得", fields.mine);
  if (fields.yours) paragraphs.push("## 你记得", fields.yours);
  let assets = previous?.assets || [];
  const photo = input.get("photo");
  if (photo?.name) {
    const kind = rasterType(photo.name);
    if (!kind || (photo.type && photo.type !== kind)) throw new Error("请选择支持的照片格式");
    const ext = photo.name.split(".").pop().toLowerCase();
    const path = "photos/original." + ext;
    assets = [{ path, blob: photo.slice(0, photo.size, kind) }];
  }
  if (assets.length) paragraphs.push("![小记配图](" + assets[0].path + ")");
  const source = createMarkdown({ ...fields, tags, body: paragraphs.join("\n\n") });
  const id = previous?.id ?? "draft:" + localId();
  const path = fields.date + "-" + id.slice(6) + ".md";
  return { ...parseNote(path, source), id, path, fields, assets, revision: localId() };
}

function showEditor(state, note) {
  const { editor } = state.ui;
  if (state.editing !== (note?.id || null)) {
    if (state.dirty && !window.confirm("放弃表单中尚未保存的修改？")) return;
    state.form.reset();
    for (const [key, value] of Object.entries(note?.fields || {})) {
      state.form.elements.namedItem(key).value = value;
    }
    state.form.elements.date.value = note?.date || localDay();
    state.form.elements.tags.value = note?.tags.join("，") || "";
    state.editing = note?.id || null;
    state.previous = note;
    state.dirty = false;
  }
  editor.hidden = false;
  const title = state.form.querySelector("h2");
  title.textContent = note ? "编辑小记" : "写一篇小记";
  state.form.querySelector("[data-photo]").textContent = note?.assets.length ?
    "已保存一张配图。未选择新文件时沿用原图。" : "";
  state.form.elements.title.focus();
}

async function reloadDrafts(state) {
  state.drafts = await draftAction("getAll");
  redraw(state);
}

async function save(state, event) {
  event.preventDefault();
  const button = state.form.querySelector("[type=submit]");
  button.disabled = true;
  try {
    const note = readDraft(state.form, state.previous);
    await draftAction("put", note, state.previous?.revision);
    state.selected = note.id;
    state.ui.search.value = "";
    state.dirty = false;
    state.editing = undefined;
    state.previous = undefined;
    state.ui.editor.hidden = true;
    await reloadDrafts(state);
    message(state, "已保存到当前浏览器。可导出 Markdown 和配图留作备份。");
  } catch (error) {
    message(state, "保存未完成，表单仍保留。" + error.message);
  } finally {
    button.disabled = false;
  }
}

async function removeNote(state, note) {
  if (!window.confirm("从这个浏览器删除《" + note.title + "》及其配图？")) return;
  try {
    await draftAction("delete", note.id, note.revision);
    if (state.editing === note.id) {
      state.ui.editor.hidden = true;
      state.dirty = false;
      state.editing = undefined;
      state.previous = undefined;
    }
    await reloadDrafts(state);
    message(state, "已删除这篇本机小记。");
  } catch (error) {
    message(state, "删除未完成。" + error.message);
  }
}

async function loadSelection(state, input) {
  if (!input.files?.length) return;
  const version = ++state.importVersion;
  message(state, "正在读取本地文件…");
  try {
    const loose = input.dataset.file === "files";
    const picked = Array.from(input.files);
    const onlyPictures = loose && picked.every(file => !/\.(md|markdown)$/i.test(file.name));
    if (onlyPictures && !state.looseFiles.length) {
      message(state, "请先选择 Markdown 小记，再补选配图。");
      return;
    }
    const files = onlyPictures ? [...state.looseFiles, ...picked] : picked;
    const { notes, errors } = await readFolder(files, loose);
    if (version !== state.importVersion) return;
    state.looseFiles = loose ? files : [];
    state.folder = notes;
    state.ui.search.value = "";
    state.selected = findNotes(notes)[0]?.id;
    redraw(state);
    const warning = errors.length ? " 跳过：" + errors.join("、") : "";
    message(state, "已读取 " + notes.length + " 篇。刷新后可重新选择资料。" + warning);
  } catch (error) {
    if (version === state.importVersion) message(state, "读取未完成。" + error.message);
  } finally {
    input.value = "";
  }
}

function showNote(state, note) {
  const { detail } = state.ui;
  const meta = [note.date, note.place, ...note.tags].filter(Boolean).join(" · ");
  detail.append(element("p", meta, "desk-meta"), element("h2", note.title));
  drawBody(detail, note, state.urls);
  const controls = element("div", undefined, "desk-actions");
  controls.append(action("下载 Markdown", () => sourceDownload(note)));
  if (note.id.startsWith("draft:")) {
    controls.append(action("编辑", () => showEditor(state, note)));
    controls.append(action("删除", () => removeNote(state, note)));
  } else {
    controls.append(element("p", "目录原文可在本地编辑，改好后重新打开目录。", "desk-help"));
  }
  const back = action("返回小记目录", () => state.ui.list.querySelector('[aria-current="true"]').focus());
  back.className = "desk-list-return";
  controls.append(back);
  detail.append(controls);
}

function listRow(state, note) {
  const row = action("", () => {
    state.selected = note.id;
    redraw(state);
    if (window.matchMedia("(max-width: 42rem)").matches) {
      state.ui.detail.focus({ preventScroll: true });
      state.ui.detail.scrollIntoView({ block: "start" });
    } else {
      state.ui.list.querySelector('[aria-current="true"]')?.focus({ preventScroll: true });
    }
  });
  row.setAttribute("aria-current", String(state.selected === note.id));
  row.append(element("strong", note.title));
  const origin = note.id.startsWith("draft:") ? "本机保存" : note.path;
  row.append(element("span", note.date + " · " + origin));
  return row;
}

function redraw(state) {
  const notes = findNotes([...state.drafts, ...state.folder], state.ui.search.value);
  const selected = notes.find(note => note.id === state.selected) || notes[0];
  state.selected = selected?.id;
  state.urls.forEach(url => URL.revokeObjectURL(url));
  state.urls = [];
  state.ui.list.replaceChildren(...notes.map(note => listRow(state, note)));
  state.ui.count.textContent = "共 " + notes.length + " 篇";
  state.ui.detail.replaceChildren();
  if (selected) return showNote(state, selected);
  const search = state.ui.search.value.trim();
  const title = search ? "没有找到小记" : "书桌上还没有小记";
  const hint = search ? "换一个日期或关键词试试。" : "写一句今天的事，或打开已有的资料目录。";
  state.ui.detail.append(element("h2", title), element("p", hint, "desk-help"));
}

async function exportAll(state, button) {
  const notes = [...state.drafts, ...state.folder];
  if (!notes.length) return message(state, "书桌里还没有可导出的小记。");
  button.disabled = true;
  try {
    download(await archiveNotes(notes), "西窗小记-" + localDay() + ".zip");
    const partial = notes.some(note => note.photos.some(photo =>
      !note.assets.some(asset => asset.path === photo.path)));
    const info = partial ? " 部分配图缺失，解压后可按原文路径补回。" : "";
    message(state, "已生成 " + notes.length + " 篇小记的 ZIP 备份。" + info);
  } catch (error) {
    message(state, "导出未完成。" + error.message);
  } finally {
    button.disabled = false;
  }
}

function bind(state, root) {
  const get = name => root.querySelector('[data-do="' + name + '"]');
  get("write").onclick = () => showEditor(state, undefined);
  get("export").onclick = event => exportAll(state, event.currentTarget);
  for (const kind of ["folder", "files"]) {
    const input = root.querySelector('[data-file="' + kind + '"]');
    if (kind === "folder" && !("webkitdirectory" in input)) get(kind).hidden = true;
    get(kind).onclick = () => input.click();
    input.onchange = () => loadSelection(state, input);
  }
  state.ui.search.oninput = () => redraw(state);
  state.form.onsubmit = event => save(state, event);
  state.form.oninput = () => { state.dirty = true; };
  state.form.querySelector("[data-cancel]").onclick = () => { state.ui.editor.hidden = true; };
  state.form.querySelector("[data-backup]").onclick = () => {
    try {
      sourceDownload(readDraft(state.form, state.previous));
      message(state, "已生成 Markdown 文件；单篇 Markdown 仅含配图的相对路径。");
    } catch (error) {
      message(state, error.message);
    }
  };
  window.addEventListener("focus", () => reloadDrafts(state).catch(() => {
    message(state, "无法读取浏览器存储，仍可读取资料目录。");
  }));
}

export function mountJournal(root) {
  const ui = makeDesk(root);
  const state = {
    ui, drafts: [], folder: [], looseFiles: [], urls: [], form: makeForm(), importVersion: 0,
    selected: undefined, editing: undefined, dirty: false, previous: undefined
  };
  ui.editor.append(state.form);
  bind(state, root);
  redraw(state);
  reloadDrafts(state).catch(() => {
    message(state, "此浏览器未开放本地存储。可以打开资料目录，或将表单下载为 Markdown。");
  });
}
