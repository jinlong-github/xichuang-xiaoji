import { mountRecovery } from "./desk-recovery.js";
import { timelineIndex } from "./timeline-index.js";
import { sameMemoryList } from "./memory-list.js";
import { committedSearch } from "./search-input.js";
import { uiMessage, original } from "./language.js";
import { previewMode } from "./preview-mode.js";
import { findNotes } from "./markdown.js";
import { download, draftAction, readFolder, readLegacyDrafts } from "./note-files.js";
import { downloadNoteAssets, privateCloudCopy } from "./cloud-notes.js";
import { accessState, can, canReadPrivate, requirePermission } from "./access.js";
import { canNoteAction, requireNoteAction } from "./journal-permissions.js";
import { requireCollectionAccess } from "./journal-permissions.js";
import { archiveNotes } from "./note-archive.js";
import { action, drawNote, element, makeDesk, makeForm } from "./journal-view.js";
import { bindDraftEditor, localDay, sourceDownload } from "./journal-editor.js";
import { stageOf } from "./journey-data.js";
import { memoryPage, memoryPageSize, pagination } from "./pagination.js";

function canUseDesk(state) {
  return !state.disposed && canReadPrivate() && state.identity === accessState().user?.id;
}

function clearJournal(state, root) {
  state.disposed = true;
  state.readVersion++;
  state.importVersion++;
  state.urls.splice(0).forEach(url => URL.revokeObjectURL(url));
  state.index = state.indexDrafts = state.indexFolder = state.detailNote = null;
  state.drafts = [];
  state.folder = [];
  state.looseFiles = [];
  state.recovery.dispose();
  state.editor.dispose();
  if (root.contains(state.ui.status)) root.replaceChildren();
}

function message(state, text) {
  if (!canUseDesk(state)) return;
  state.ui.status.textContent = text;
}

async function reloadDrafts(state, reportError = true) {
  if (!canUseDesk(state)) return;
  const version = ++state.readVersion;
  const before = state.drafts;
  try {
    const notes = await draftAction("getAll");
    if (version !== state.readVersion || !canUseDesk(state)) return;
    // A write finished while this snapshot was being read. Fetch its committed version.
    if (before !== state.drafts) return reloadDrafts(state, reportError);
    // An unchanged refresh shouldn't detach the focused row or re-open its photos.
    if (sameMemoryList(before, notes)) return;
    state.drafts = notes;
    redraw(state);
  } catch {
    if (reportError && version === state.readVersion) {
      message(state, "暂时无法读取时光集。请检查网络或登录状态，未保存的表单仍保留。");
    }
  }
}

async function changeDraft(state, action, value, revision, progress) {
  if (!canUseDesk(state)) throw new Error("当前登录已改变，请重新打开书桌。");
  try {
    const previous = state.drafts.find(note => note.id === value?.id);
    return await draftAction(action, value, revision, previous, progress);
  } catch (error) {
    // Refresh the list after a conflicting write; the editor keeps its unsaved text.
    reloadDrafts(state, false);
    throw error;
  }
}

async function removeNote(state, note, recycle = false) {
  requireNoteAction("delete", note);
  const warning = recycle ? "删除后可在本页临时恢复，刷新后失效。继续吗？" :
    "从时光集中删除《" + note.title + "》及其配图？";
  if (!window.confirm(uiMessage(warning))) return;
  try {
    if (recycle && note.assets.reduce((n, a) => n + (a.size || a.blob?.size || 0), 0) >
        18 * 1024 * 1024) return message(state, "配图过大，请先导出备份。");
    if (recycle || state.editor.needsPhotoBackup(note)) {
      note.assets = (await downloadNoteAssets(note)).assets;
    }
    if (!canUseDesk(state)) return;
    await changeDraft(state, "delete", note, note.revision);
    if (!canUseDesk(state)) return;
    state.drafts = state.drafts.filter(draft => draft.id !== note.id);
    if (recycle) state.recovery.keep(note, true);
    const kept = state.editor.removed(note);
    redraw(state);
    message(state, kept ? "已删除原小记。表单中的修改仍可另存为新小记。" : "已删除这篇小记。");
    window.dispatchEvent(new CustomEvent("journal:changed"));
  } catch (error) {
    message(state, "删除未完成。" + error.message);
  }
}

async function loadSelection(state, input) {
  requireCollectionAccess();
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
    if (version !== state.importVersion || !canUseDesk(state)) return;
    state.looseFiles = loose ? files : [];
    state.folder = notes;
    state.ui.search.value = "";
    state.query.reset();
    state.ui.stage.value = "all";
    state.selected = findNotes(notes)[0]?.id;
    redraw(state);
    const warning = errors.length ? " 跳过：" + errors.join("、") : "";
    message(state, "已预览 " + notes.length + " 篇。选中后可存入时光集。" + warning);
  } catch (error) {
    if (version === state.importVersion) message(state, "读取未完成。" + error.message);
  } finally {
    input.value = "";
  }
}

function returnToDeskList(state, placement) {
  const button = action("返回小记目录", () => {
    const row = state.ui.list.querySelector('[aria-current="true"]');
    if (!row) return;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center", behavior: "instant" });
  });
  button.className = "desk-list-return";
  button.dataset.deskReturn = placement;
  return button;
}

function showNote(state, note) {
  const { detail } = state.ui;
  detail.append(returnToDeskList(state, "top"));
  drawNote(detail, note, state.urls);
  const controls = element("div", undefined, "desk-actions");
  controls.append(action("下载 Markdown", () => sourceDownload(note)));
  if (note.id.startsWith("draft:")) {
    if (canNoteAction("put", note)) controls.append(action("编辑", () => state.editor.open(note)));
    if (canNoteAction("delete", note)) {
      if (can("notesCreate")) {
        controls.append(action("移入临时回收站", () => removeNote(state, note, true)));
      }
      controls.append(action("删除", () => removeNote(state, note)));
    }
  } else if (canNoteAction("put", null, { ...note, published: false })) {
    controls.append(action("存入时光集（私密）", () => importNote(state, note)));
  }
  controls.append(returnToDeskList(state, "bottom"));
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
  row.append(original(element("strong", note.title)));
  const origin = note.id.startsWith("draft:") ? (note.published ? "公开" : "私密") : "文件预览";
  row.append(element("span", note.date + " · " + stageOf(note).label + " · " + origin));
  return row;
}

function redraw(state, keepDetail = false) {
  if (!canUseDesk(state)) return;
  const stage = state.ui.stage.value;
  if (state.indexDrafts !== state.drafts || state.indexFolder !== state.folder) {
    state.index = timelineIndex([...state.drafts, ...state.folder]);
    state.indexDrafts = state.drafts;
    state.indexFolder = state.folder;
  }
  const notes = state.index.search({ query: state.query(), stage: stage === "all" ? "" : stage });
  const selectedIndex = notes.findIndex(note => note.id === state.selected);
  const page = selectedIndex < 0 ? 0 : Math.floor(selectedIndex / memoryPageSize);
  const view = memoryPage(notes, page);
  const selected = notes[selectedIndex] || view.items[0];
  state.selected = selected?.id;
  state.ui.list.replaceChildren(...view.items.map(note => listRow(state, note)));
  state.ui.pages.replaceChildren(pagination(view, page => {
    state.selected = notes[page * memoryPageSize]?.id;
    redraw(state);
    state.ui.list.querySelector('[aria-current="true"]')?.focus({ preventScroll: true });
  }));
  state.ui.count.textContent = "共 " + notes.length + " 篇";
  // Filtering may change the directory without changing the open memory or its photos.
  if (keepDetail && selected && state.detailNote === selected) return;
  state.detailNote = selected;
  state.urls.splice(0).forEach(url => URL.revokeObjectURL(url));
  state.ui.detail.replaceChildren();
  if (selected) return showNote(state, selected);
  const search = state.ui.search.value.trim() || stage !== "all";
  const title = search ? "没有找到小记" : "书桌上还没有小记";
  const hint = search ? "换一个阶段或关键词试试。" : "写一句今天的事，或打开已有的资料目录。";
  state.ui.detail.append(element("h2", title), element("p", hint, "desk-help"));
}

async function exportAll(state, button) {
  requireCollectionAccess();
  const notes = [...state.drafts, ...state.folder];
  if (!notes.length) return message(state, "书桌里还没有可导出的小记。");
  button.disabled = true;
  try {
    const loaded = [];
    for (const note of notes) loaded.push(await downloadNoteAssets(note));
    const archive = await archiveNotes(loaded);
    if (!canUseDesk(state)) return;
    download(archive, "西窗小记-" + localDay() + ".zip");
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

async function importNote(state, note) {
  requirePermission("notesCreate");
  try {
    const copy = await privateCloudCopy(note);
    if (!canUseDesk(state)) return;
    state.folder = state.folder.filter(item => item.id !== note.id);
    state.selected = copy.id;
    await reloadDrafts(state);
    message(state, "已存入时光集，当前为私密记录。编辑时可以选择公开。");
    window.dispatchEvent(new CustomEvent("journal:changed"));
    return true;
  } catch (error) {
    message(state, "导入未完成。" + error.message);
    return false;
  }
}

async function migrateLegacy(state, button) {
  requirePermission("notesCreate");
  button.disabled = true;
  let count = 0;
  try {
    const existing = new Set((await draftAction("getAll")).map(note => note.id));
    const old = (await readLegacyDrafts()).filter(note => !existing.has(note.id));
    if (!canUseDesk(state)) return;
    if (!old.length) return message(state, "没有尚未迁移的旧版本机记录。");
    if (!window.confirm(uiMessage("将 " + old.length + " 篇旧版记录存入时光集，默认为私密？"))) return;
    for (const note of old) {
      requirePermission("notesCreate");
      if (!canUseDesk(state)) return;
      const copy = { ...note, revision: undefined, published: false };
      await draftAction("put", copy);
      count++;
      message(state, "已迁移 " + count + " / " + old.length + " 篇。");
    }
    message(state, "已迁移 " + count + " 篇私密记录，原本机记录仍保留。");
  } catch (error) {
    message(state, "已迁移 " + count + " 篇，其余未完成。" + error.message);
  } finally {
    button.disabled = false;
    reloadDrafts(state);
    window.dispatchEvent(new CustomEvent("journal:changed"));
  }
}

function bind(state, root) {
  const get = name => root.querySelector('[data-do="' + name + '"]');
  get("write").onclick = () => { requirePermission("notesCreate"); state.editor.open(); };
  get("legacy").onclick = event => migrateLegacy(state, event.currentTarget);
  get("export").onclick = event => exportAll(state, event.currentTarget);
  for (const kind of ["folder", "files"]) {
    const input = root.querySelector('[data-file="' + kind + '"]');
    if (kind === "folder" && !("webkitdirectory" in input)) get(kind).hidden = true;
    get(kind).onclick = () => input.click();
    input.onchange = () => loadSelection(state, input);
  }
  const updateFilter = () => redraw(state, true);
  state.query = committedSearch(state.ui.search, updateFilter);
  state.ui.stage.onchange = updateFilter;
}

function syncPermissions(state, root) {
  if (!canUseDesk(state)) return clearJournal(state, root);
  for (const name of ["write", "legacy"]) {
    root.querySelector('[data-do="' + name + '"]').hidden = !can("notesCreate") ||
      (name === "legacy" && previewMode());
  }
  state.ui.permissions.textContent = previewMode() ?
    "开发体验：记录及照片仅保存在本浏览器，不会上传或公开到正式网站。" :
    accessState().canWrite ?
    "操作按当前授权显示；权限变化会自动同步，未保存内容仍保留。" :
    "当前为只读成员，可以浏览私密记录和下载备份；修改权限由管理员开启。";
  state.recovery.render();
  state.editor.syncPermissions();
  redraw(state);
}

export function mountJournal(root) {
  requireCollectionAccess();
  const ui = makeDesk(root);
  const state = {
    ui, drafts: [], folder: [], looseFiles: [], urls: [], importVersion: 0, readVersion: 0,
    identity: accessState().user?.id, disposed: false
  };
  const form = makeForm();
  ui.editor.append(form);
  state.editor = bindDraftEditor(form, ui.editor, {
    active: () => canUseDesk(state),
    onCache: saved => {
      if (saved === false) message(state, "暂存不可用，请下载草稿或及时保存。");
      state.recovery.render();
    },
    getLatest: async id => (await draftAction("getAll")).find(note => note.id === id),
    persist: (note, revision, progress) => changeDraft(state, "put", note, revision, progress),
    committed: (note, select) => {
      if (!canUseDesk(state)) return;
      state.recovery.keep(state.drafts.find(draft => draft.id === note.id), false);
      state.drafts = [...state.drafts.filter(draft => draft.id !== note.id), note];
      if (select) {
        state.selected = note.id;
        ui.search.value = "";
        state.query.reset();
        ui.stage.value = "all";
      }
      redraw(state);
      window.dispatchEvent(new CustomEvent("journal:changed"));
    },
    notify: text => message(state, text)
  });
  state.recovery = mountRecovery(ui.editor, state.editor, note => importNote(state, note));
  bind(state, root);
  syncPermissions(state, root);
  const refresh = () => canUseDesk(state) ? reloadDrafts(state) : clearJournal(state, root);
  refresh.syncPermissions = () => syncPermissions(state, root);
  refresh.openPrompt = title => {
    if (canUseDesk(state) && can("notesCreate")) state.editor.openPrompt(title);
  };
  refresh.dispose = () => clearJournal(state, root);
  refresh();
  return refresh;
}
