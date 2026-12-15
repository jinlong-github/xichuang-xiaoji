import { saveDraft, clearDraft, fillDraft } from "./draft-cache.js";
import { uiMessage } from "./language.js";
import { memoryHeadings } from "./participants.js";
import { createMarkdown, parseNote } from "./markdown.js";
import { download } from "./note-files.js";
import { readPhotos, showRetainedPhotos, clearRetainedPhotos } from "./photo-editor.js";
import { stageOf, tagsForStage, withoutStageTags } from "./journey-data.js";
import { beijingDay } from "./story-time.js";
import { accessState, can } from "./access.js";
import { noteRequirements, requireNoteAction } from "./journal-permissions.js";
import { permissionLabel } from "./permissions.js";

export function localDay(instant = new Date()) {
  return beijingDay(instant);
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

function readImportedDraft(form, previous) {
  const source = form.elements.source.value;
  const note = parseNote(previous.path, source);
  const paths = new Set(note.photos.map(photo => photo.path));
  const assets = (previous.assets || []).filter(asset => paths.has(asset.path));
  return {
    ...note, id: previous.id || "draft:" + localId(), path: previous.path, assets,
    revision: localId(), published: Boolean(form.elements.published?.checked)
  };
}

function readDraft(form, previous) {
  if ((previous?.id || previous?.raw) && !previous.fields && form.elements.source) {
    return readImportedDraft(form, previous);
  }
  const input = new FormData(form);
  const text = key => String(input.get(key) || "").trim();
  const fields = Object.fromEntries(["title", "date", "place", "mine", "yours"].map(key =>
    [key, text(key)]));
  if (form.elements.time?.value) fields.time = form.elements.time.value;
  const inputTags = text("tags").split(/[,，]/).map(tag => tag.trim()).filter(Boolean);
  const tags = tagsForStage(inputTags, text("stage") || "daily");
  if (!fields.mine && !fields.yours) throw new Error("请至少写下一段回忆");
  const paragraphs = ["# " + fields.title];
  if (fields.mine) paragraphs.push("## " + memoryHeadings[0], fields.mine);
  if (fields.yours) paragraphs.push("## " + memoryHeadings[1], fields.yours);
  const assets = readPhotos(form, previous, input);
  for (const asset of assets) paragraphs.push("![小记配图](" + asset.path + ")");
  const source = createMarkdown({ ...fields, tags, body: paragraphs.join("\n\n") });
  const id = previous?.id ?? "draft:" + localId();
  const path = fields.date + "-" + id.slice(6) + ".md";
  const published = Boolean(form.elements.published?.checked);
  return { ...parseNote(path, source), id, path, fields, assets, published, revision: localId() };
}

function describeForm(form, note) {
  const imported = Boolean((note?.id || note?.raw) && !note.fields && form.elements.source);
  const structured = form.querySelector("[data-structured]");
  const raw = form.querySelector("[data-raw-editor]");
  if (structured) structured.hidden = imported;
  if (raw) raw.hidden = !imported;
  if (form.elements.title) form.elements.title.required = !imported;
  form.querySelector("h2").textContent = note?.id ? "编辑小记" : "写一篇小记";
  form.querySelector("[data-photo]").textContent = note?.assets?.length ?
    "已有配图默认保留，取消勾选后保存即可移除。" : "";
}

function currentPermissions(state) {
  if (!state.session) return [];
  const previous = state.session.note;
  let next = { assets: previous?.assets || [], published: state.form.elements.published?.checked };
  try { next = readDraft(state.form, previous); }
  catch { /* Invalid draft text is handled by normal form validation at save time. */ }
  return noteRequirements("put", previous, next);
}

function syncEditorPermissions(state) {
  const { form, session, allows } = state;
  const missing = currentPermissions(state).find(key => !allows(key));
  form.querySelector("[type=submit]").disabled = Boolean(state.saving || missing || session?.stale);
  const conflict = form.querySelector("[data-edit-conflict]");
  conflict.hidden = !session?.conflict;
  form.querySelector("[data-draft-zip]").disabled =
    !session || state.saving || Boolean(session.exporting);
  form.querySelector("[data-review-latest]").disabled = Boolean(session?.reviewing);
  const photoLocked = state.saving || !allows("photosManage");
  if (form.elements.photo) form.elements.photo.disabled = photoLocked;
  for (const control of form.querySelectorAll("[data-keep-photo]")) {
    control.disabled = photoLocked;
  }
  if (form.elements.published) {
    const field = form.elements.published;
    const mayWithdraw = field.checked && !session?.note?.published;
    field.disabled = !allows("notesPublish") && !mayWithdraw;
  }
  const notice = form.querySelector("[data-permission-notice]");
  if (notice) notice.textContent = missing ?
    "“" + permissionLabel(missing) + "”权限已关闭。表单已保留，可下载当前 Markdown。" : "";
}

function openEditor(state, note) {
  const { session, form } = state;
  if (!session || session.note?.id !== note?.id || session.note?.revision !== note?.revision) {
    if (session?.changes && !window.confirm(uiMessage("放弃表单中尚未保存的修改？"))) return;
    if (session?.changes) clearDraft();
    form.reset();
    for (const [key, value] of Object.entries(note?.fields || {})) {
      form.elements.namedItem(key).value = value;
    }
    if (form.elements.time) form.elements.time.value = note?.time || "";
    form.elements.date.value = note?.date || localDay();
    form.elements.tags.value = withoutStageTags(note?.tags).join("，");
    form.elements.stage.value = stageOf(note).id;
    if (form.elements.published) form.elements.published.checked = Boolean(note?.published);
    if (form.elements.source) form.elements.source.value = note?.source || "";
    state.session = { note, changes: 0 };
    clearReview(form);
    showRetainedPhotos(form, note);
  }
  state.panel.hidden = false;
  describeForm(form, state.session.note);
  syncEditorPermissions(state);
  const raw = (note?.id || note?.raw) && !note.fields && form.elements.source;
  const target = raw ? "source" : "title";
  const compact = Boolean(state.compact?.matches);
  if (compact) form.scrollIntoView({ block: "start", behavior: "instant" });
  form.elements[target].focus({ preventScroll: compact });
}

// A daily prompt must never overwrite a draft, even if the editor was hidden.
function openPrompt(state, prompt) {
  if (state.saving || !state.allows("notesCreate")) return;
  if (state.session?.changes) {
    state.panel.hidden = false;
    state.notify("已有未保存的小记，请先完成它。");
    return;
  }
  openEditor(state, undefined);
  if (state.session?.note || state.panel.hidden) return;
  const form = state.form;
  if (["title", "mine", "yours"].some(key => form.elements[key].value.trim())) return;
  const value = typeof prompt === "string" ? { title: prompt } : prompt;
  for (const key of ["title", "date", "place", "mine", "yours"]) {
    if (typeof value[key] === "string") form.elements[key].value = value[key];
  }
  form.elements.stage.value = "daily";
  state.session.changes++;
  cacheEditor(state);
  syncEditorPermissions(state);
  form.elements.mine.focus();
}

async function exportDraft(state) {
  const { form, session } = state;
  if (!session || state.saving || session.exporting || !state.active()) return;
  session.exporting = true;
  syncEditorPermissions(state);
  try {
    const note = readDraft(form, session.note);
    // Export newly selected files locally; never fetch retained cloud photos for a draft.
    const assets = note.assets.filter(asset => !asset.id && asset.blob);
    const { archiveNotes } = await import("./note-archive.js");
    const archive = await archiveNotes([{ ...note, assets }]);
    if (state.session !== session || !state.active()) return;
    state.saveFile(archive, "西窗小记-我的草稿.zip");
    state.notify("已下载草稿和本次所选照片；旧配图未包含，也没有保存到网站。");
  } catch (error) {
    if (state.session === session && state.active()) state.notify("草稿下载未完成。" + error.message);
  } finally {
    session.exporting = false;
    if (state.session === session) syncEditorPermissions(state);
  }
}

function clearReview(form) {
  const latest = form.querySelector("[data-latest-source]");
  latest.hidden = true;
  latest.textContent = "";
  form.querySelector("[data-conflict-status]").textContent = "";
}

async function reviewLatest(state) {
  const { form, session } = state;
  if (!session?.conflict || session.reviewing || !state.active()) return;
  const previous = session.note;
  session.reviewing = true;
  clearReview(form);
  const status = form.querySelector("[data-conflict-status]");
  status.textContent = "正在读取最新版本…";
  syncEditorPermissions(state);
  try {
    const note = await state.getLatest(previous.id);
    if (state.session !== session || session.note !== previous || !state.active()) return;
    if (note?.revision === previous.revision) {
      status.textContent = "未发现更新的版本，可以重试保存。";
      return;
    }
    session.stale = true;
    if (!note) {
      status.textContent = "原小记已不可读取。你的草稿仍可下载。";
      return;
    }
    const latest = form.querySelector("[data-latest-source]");
    latest.textContent = note.source;
    latest.hidden = false;
    status.textContent = "下方是已保存的最新原文。你的草稿没有被替换。";
  } catch {
    if (state.session === session && session.note === previous && state.active()) {
      status.textContent = "暂时读不到最新版本。你的草稿仍可下载。";
    }
  } finally {
    session.reviewing = false;
    if (state.session === session) syncEditorPermissions(state);
  }
}

function reportSave(state, session, done, total) {
  if (state.session !== session || !state.active()) return;
  const prefix = uiMessage(done === total ? "正在提交…" : "正在准备配图…");
  state.notify(prefix + (total ? " " + done + "/" + total : ""));
}

async function saveEditor(state, event) {
  event.preventDefault();
  const { session, form } = state;
  const button = form.querySelector("[type=submit]");
  if (!session || state.saving || session.stale) return;
  const changes = session.changes;
  state.saving = true;
  button.disabled = true;
  let note;
  try {
    note = readDraft(form, session.note);
    requireNoteAction("put", session.note, note, state.allows);
    syncEditorPermissions(state);
    state.notify(uiMessage("正在保存小记和配图…"));
    await state.persist(note, session.note?.revision, (done, total) =>
      reportSave(state, session, done, total));
  } catch (error) {
    if (state.session === session && session.note?.id && error.status === 409) {
      session.conflict = true;
    }
    const uncertain = ["TypeError", "TimeoutError", "AbortError"].includes(error.name);
    state.notify(uncertain ? uiMessage("连接中断，请先检查目录是否已保存，再决定是否重试。") :
      "保存未完成，表单仍保留。" + error.message);
    return;
  } finally {
    state.saving = false;
    syncEditorPermissions(state);
  }
  const sameEditor = state.session === session;
  const newerInput = sameEditor && session.changes !== changes;
  if (newerInput) {
    session.note = note;
    if (form.elements.photo) form.elements.photo.value = "";
    showRetainedPhotos(form, note);
    describeForm(form, note);
    syncEditorPermissions(state);
  } else if (sameEditor) {
    if (session.cached) clearDraft();
    state.onCache?.();
    clearRetainedPhotos(form);
    clearReview(form);
    state.session = undefined;
    state.panel.hidden = true;
  }
  state.committed(note, sameEditor);
  state.notify(newerInput ? "已保存提交时的内容，之后的修改仍在表单里，可再次保存。" :
    note.published ? "已保存并公开，游客现在可以浏览。" : "已保存为私密记录，仅成员和管理员可见。");
}

function recoveredPhotos(previous, downloaded) {
  return previous.map(asset => {
    if (asset.blob || !asset.id) return asset;
    return downloaded.find(photo =>
      photo.id === asset.id && photo.path === asset.path && photo.blob) || asset;
  });
}

function removeFromEditor(state, note) {
  const session = state.session;
  if (session?.note?.id !== note.id) return;
  if (session.changes) {
    // The refreshed list may contain a different object than the open editor session.
    const raw = !session.note.fields && state.form.elements.source;
    const assets = recoveredPhotos(session.note.assets, note.assets);
    session.note = { assets, ...(raw ? { raw: true, path: session.note.path } : {}) };
    session.conflict = session.stale = false;
    clearReview(state.form);
    describeForm(state.form, session.note);
    syncEditorPermissions(state);
    return true;
  }
  clearRetainedPhotos(state.form);
  state.session = undefined;
  state.panel.hidden = true;
}

function cacheEditor(state) {
  if (!state.active() || !state.session || !state.onCache) return;
  const saved = saveDraft(accessState().user, state.form, state.session.note);
  state.session.cached = saved;
  state.onCache(saved);
}

function restoreText(state, item) {
  if (state.saving || !state.active() || !state.allows("notesCreate")) return;
  if (state.session?.changes && !window.confirm(uiMessage("放弃表单中尚未保存的修改？"))) return;
  state.session = undefined;
  const raw = item.path ? { raw: true, path: item.path, assets: [] } : undefined;
  openEditor(state, raw);
  fillDraft(state.form, item);
  state.session.changes++;
  state.session.cached = true;
  syncEditorPermissions(state);
  state.notify(uiMessage("已恢复文字，请重新选择新照片并确认后保存。"));
}

function moveExtraFields(form, compact) {
  const fields = form.querySelector(".desk-extra-fields");
  const focused = fields.contains(document.activeElement) ? document.activeElement : null;
  if (compact) form.querySelector("[data-desk-last-text]").after(fields);
  else form.querySelector(".desk-fields").append(fields);
  fields.open = !compact || Boolean(focused);
  focused?.focus({ preventScroll: true });
}

export function bindDraftEditor(form, panel, { persist, committed, notify, allows = can,
  active = () => true, getLatest, onCache, saveFile = download }) {
  const compact = globalThis.window?.matchMedia?.("(max-width: 42rem)");
  const arrange = () => moveExtraFields(form, compact.matches);
  if (compact) {
    compact.addEventListener("change", arrange);
    arrange();
  }
  const state = { form, panel, persist, committed, notify, allows, active, getLatest, saveFile,
    onCache, compact, saving: false };
  form.querySelector("[data-review-latest]").onclick = () => reviewLatest(state);
  form.querySelector("[data-draft-zip]").onclick = () => exportDraft(state);
  form.onsubmit = event => saveEditor(state, event);
  form.oninput = () => {
    if (state.session) state.session.changes++;
    cacheEditor(state);
    syncEditorPermissions(state);
  };
  form.querySelector("[data-cancel]").onclick = () => { panel.hidden = true; };
  form.querySelector("[data-backup]").onclick = () => {
    try {
      sourceDownload(readDraft(form, state.session?.note));
      notify("已生成 Markdown 文件。单篇 Markdown 仅含配图的相对路径。");
    } catch (error) {
      notify(error.message);
    }
  };
  return {
    restore: item => restoreText(state, item),
    open: note => openEditor(state, note), removed: note => removeFromEditor(state, note),
    openPrompt: title => openPrompt(state, title),
    needsPhotoBackup: note => state.session?.note?.id === note.id && state.session.changes > 0,
    syncPermissions: () => syncEditorPermissions(state),
    dispose() {
      compact?.removeEventListener("change", arrange);
      clearRetainedPhotos(form);
      state.session = undefined;
      form.reset();
      form.onsubmit = null;
      form.oninput = null;
      panel.replaceChildren();
    }
  };
}
