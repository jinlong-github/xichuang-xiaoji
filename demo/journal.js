import { findNotes } from "./markdown.js";
import { download, draftAction, readFolder } from "./note-files.js";
import { archiveNotes } from "./note-archive.js";
import { action, drawNote, element, makeDesk, makeForm } from "./journal-view.js";
import { bindDraftEditor, localDay, sourceDownload } from "./journal-editor.js";
import { stageOf } from "./journey-data.js";

function message(state, text) {
  state.ui.status.textContent = text;
}

async function reloadDrafts(state, reportError = true) {
  const version = ++state.readVersion;
  const before = state.drafts;
  try {
    const notes = await draftAction("getAll");
    if (version !== state.readVersion) return;
    // A write finished while this snapshot was being read. Fetch its committed version.
    if (before !== state.drafts) return reloadDrafts(state, reportError);
    state.drafts = notes;
    redraw(state);
  } catch {
    if (reportError && version === state.readVersion) {
      message(state, "无法读取浏览器存储。可以打开资料目录，或将表单下载为 Markdown。");
    }
  }
}

async function changeDraft(state, action, value, revision) {
  try {
    return await draftAction(action, value, revision);
  } catch (error) {
    // Refresh the list after a conflicting write; the editor keeps its unsaved text.
    reloadDrafts(state, false);
    throw error;
  }
}

async function removeNote(state, note) {
  if (!window.confirm("从这个浏览器删除《" + note.title + "》及其配图？")) return;
  try {
    await changeDraft(state, "delete", note.id, note.revision);
    state.drafts = state.drafts.filter(draft => draft.id !== note.id);
    const kept = state.editor.removed(note);
    redraw(state);
    message(state, kept ? "已删除原小记。表单中的修改仍可另存为新小记。" : "已删除这篇本机小记。");
    window.dispatchEvent(new CustomEvent("journal:changed"));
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
    state.ui.stage.value = "all";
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
  drawNote(detail, note, state.urls);
  const controls = element("div", undefined, "desk-actions");
  controls.append(action("下载 Markdown", () => sourceDownload(note)));
  if (note.id.startsWith("draft:")) {
    controls.append(action("编辑", () => state.editor.open(note)));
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
  row.append(element("span", note.date + " · " + stageOf(note).label + " · " + origin));
  return row;
}

function redraw(state) {
  const stage = state.ui.stage.value;
  const notes = findNotes([...state.drafts, ...state.folder], state.ui.search.value)
    .filter(note => stage === "all" || stageOf(note).id === stage);
  const selected = notes.find(note => note.id === state.selected) || notes[0];
  state.selected = selected?.id;
  state.urls.forEach(url => URL.revokeObjectURL(url));
  state.urls = [];
  state.ui.list.replaceChildren(...notes.map(note => listRow(state, note)));
  state.ui.count.textContent = "共 " + notes.length + " 篇";
  state.ui.detail.replaceChildren();
  if (selected) return showNote(state, selected);
  const search = state.ui.search.value.trim() || stage !== "all";
  const title = search ? "没有找到小记" : "书桌上还没有小记";
  const hint = search ? "换一个阶段或关键词试试。" : "写一句今天的事，或打开已有的资料目录。";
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
  get("write").onclick = () => state.editor.open();
  get("export").onclick = event => exportAll(state, event.currentTarget);
  for (const kind of ["folder", "files"]) {
    const input = root.querySelector('[data-file="' + kind + '"]');
    if (kind === "folder" && !("webkitdirectory" in input)) get(kind).hidden = true;
    get(kind).onclick = () => input.click();
    input.onchange = () => loadSelection(state, input);
  }
  state.ui.search.oninput = () => redraw(state);
  state.ui.stage.onchange = () => redraw(state);
}

export function mountJournal(root) {
  const ui = makeDesk(root);
  const state = {
    ui, drafts: [], folder: [], looseFiles: [], urls: [], importVersion: 0, readVersion: 0
  };
  const form = makeForm();
  ui.editor.append(form);
  state.editor = bindDraftEditor(form, ui.editor, {
    persist: (note, revision) => changeDraft(state, "put", note, revision),
    committed: (note, select) => {
      state.drafts = [...state.drafts.filter(draft => draft.id !== note.id), note];
      if (select) {
        state.selected = note.id;
        ui.search.value = "";
        ui.stage.value = "all";
      }
      redraw(state);
      window.dispatchEvent(new CustomEvent("journal:changed"));
    },
    notify: text => message(state, text)
  });
  bind(state, root);
  redraw(state);
  const refresh = () => reloadDrafts(state);
  refresh();
  return refresh;
}
