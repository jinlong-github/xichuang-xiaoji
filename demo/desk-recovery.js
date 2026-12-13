import { action, element } from "./journal-view.js";
import { original } from "./language.js";
import { accessState, can } from "./access.js";
import { clearDraft, draftFor } from "./draft-cache.js";

function label(node, english) {
  node.dataset.englishText = english;
  return node;
}

function recoveryRow(item, restore, drop) {
  const row = element("div", "", "desk-actions");
  const title = original(element("strong", item.note.title));
  const kind = item.deleted ? label(element("span", "已删除"), "Deleted") :
    label(element("span", "修改前原文"), "Previous text");
  const button = label(action("恢复为私密副本", async () => {
    button.disabled = true;
    try {
      if (await restore(item.note)) drop(item);
    } finally { button.disabled = false; }
  }), "Restore private copy");
  button.disabled = !can("notesCreate") || (item.note.assets.length > 0 && !can("photosManage"));
  const forget = label(action("移除", () => drop(item)), "Forget");
  row.append(kind, title, button, forget);
  return row;
}

export function mountRecovery(root, editor, restore) {
  const items = [];
  const section = element("details", undefined, "desk-recovery");
  const heading = label(element("summary", "草稿、临时回收站与历史版本"),
    "Draft, temporary trash and history");
  const list = element("div");
  const hint = label(element("p", "文字草稿暂存本标签页，限 24 小时。临时回收与历史共 3 条，刷新即清除。",
    "desk-help"), "Text draft in this tab for 24h. Reload clears trash and history (3 total).");
  section.append(heading, hint, list);
  root.before(section);
  function drop(item) {
    const index = items.indexOf(item);
    if (index >= 0) items.splice(index, 1);
    render();
  }
  function render() {
    const draft = draftFor(accessState().user);
    section.hidden = !draft && !items.length;
    list.replaceChildren();
    if (draft) {
      const resume = label(action("恢复文字草稿", () => {
        const current = draftFor(accessState().user);
        if (current && can("notesCreate")) editor.restore(current);
      }), "Resume text draft");
      resume.disabled = !can("notesCreate");
      const discard = label(action("清除暂存", () => { clearDraft(); render(); }), "Clear draft");
      const bar = element("div", "", "desk-actions");
      bar.append(resume, discard);
      list.append(bar);
    }
    for (const item of items) list.append(recoveryRow(item, restore, drop));
  }
  function keep(note, deleted) {
    if (!note) return;
    const copy = { ...note, assets: deleted ? note.assets : [], published: false };
    items.unshift({ note: copy, deleted });
    if (items.length > 3) items.pop();
    render();
  }
  render();
  return { render, keep, dispose() { items.length = 0; section.remove(); } };
}
