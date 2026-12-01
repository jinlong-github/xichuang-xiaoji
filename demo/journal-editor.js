import { memoryHeadings } from "./participants.js";
import { createMarkdown, parseNote } from "./markdown.js";
import { download, localPhotoBlob } from "./note-files.js";
import { stageOf, tagsForStage, withoutStageTags } from "./journey-data.js";

export function localDay() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(n => String(n).padStart(2, "0")).join("-");
}

export function sourceDownload(note) {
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
  const inputTags = text("tags").split(/[,，]/).map(tag => tag.trim()).filter(Boolean);
  const tags = tagsForStage(inputTags, text("stage") || "daily");
  if (!fields.mine && !fields.yours) throw new Error("请至少写下一段回忆");
  const paragraphs = ["# " + fields.title];
  if (fields.mine) paragraphs.push("## " + memoryHeadings[0], fields.mine);
  if (fields.yours) paragraphs.push("## " + memoryHeadings[1], fields.yours);
  let assets = previous?.assets || [];
  const photo = input.get("photo");
  if (photo?.name) {
    const blob = localPhotoBlob(photo);
    if (!blob) throw new Error("请选择支持的照片格式");
    const ext = photo.name.split(".").pop().toLowerCase();
    const path = "photos/original." + ext;
    assets = [{ path, blob }];
  }
  if (assets.length) paragraphs.push("![小记配图](" + assets[0].path + ")");
  const source = createMarkdown({ ...fields, tags, body: paragraphs.join("\n\n") });
  const id = previous?.id ?? "draft:" + localId();
  const path = fields.date + "-" + id.slice(6) + ".md";
  return { ...parseNote(path, source), id, path, fields, assets, revision: localId() };
}

function describeForm(form, note) {
  form.querySelector("h2").textContent = note?.id ? "编辑小记" : "写一篇小记";
  form.querySelector("[data-photo]").textContent = note?.assets?.length ?
    "已保存一张配图。未选择新文件时沿用原图。" : "";
}

function openEditor(state, note) {
  const { session, form } = state;
  if (!session || session.note?.id !== note?.id || session.note?.revision !== note?.revision) {
    if (session?.changes && !window.confirm("放弃表单中尚未保存的修改？")) return;
    form.reset();
    for (const [key, value] of Object.entries(note?.fields || {})) {
      form.elements.namedItem(key).value = value;
    }
    form.elements.date.value = note?.date || localDay();
    form.elements.tags.value = withoutStageTags(note?.tags).join("，");
    form.elements.stage.value = stageOf(note).id;
    state.session = { note, changes: 0 };
  }
  state.panel.hidden = false;
  describeForm(form, state.session.note);
  form.elements.title.focus();
}

async function saveEditor(state, event) {
  event.preventDefault();
  const { session, form } = state;
  const button = form.querySelector("[type=submit]");
  if (!session || button.disabled) return;
  const changes = session.changes;
  button.disabled = true;
  let note;
  try {
    note = readDraft(form, session.note);
    await state.persist(note, session.note?.revision);
  } catch (error) {
    state.notify("保存未完成，表单仍保留。" + error.message);
    return;
  } finally {
    button.disabled = false;
  }
  const sameEditor = state.session === session;
  const newerInput = sameEditor && session.changes !== changes;
  if (newerInput) {
    session.note = note;
    describeForm(form, note);
  } else if (sameEditor) {
    state.session = undefined;
    state.panel.hidden = true;
  }
  state.committed(note, sameEditor);
  state.notify(newerInput ? "已保存提交时的内容，之后的修改仍在表单里，可再次保存。" :
    "已保存到当前浏览器。可导出 Markdown 和配图留作备份。");
}

function removeFromEditor(state, note) {
  const session = state.session;
  if (session?.note?.id !== note.id) return;
  if (session.changes) {
    // Keep unsaved text and its original photo as a new draft when its source is deleted.
    session.note = { assets: session.note.assets };
    describeForm(state.form, session.note);
    return true;
  }
  state.session = undefined;
  state.panel.hidden = true;
}

export function bindDraftEditor(form, panel, { persist, committed, notify }) {
  const state = { form, panel, persist, committed, notify };
  form.onsubmit = event => saveEditor(state, event);
  form.oninput = () => { if (state.session) state.session.changes++; };
  form.querySelector("[data-cancel]").onclick = () => { panel.hidden = true; };
  form.querySelector("[data-backup]").onclick = () => {
    try {
      sourceDownload(readDraft(form, state.session?.note));
      notify("已生成 Markdown 文件。单篇 Markdown 仅含配图的相对路径。");
    } catch (error) {
      notify(error.message);
    }
  };
  return { open: note => openEditor(state, note), removed: note => removeFromEditor(state, note) };
}
