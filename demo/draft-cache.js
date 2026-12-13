// One text-only draft per tab. Never cache files, publication flags or credentials.
const key = "xichuang:desk-draft:v1";
const fields = ["title", "date", "time", "tags", "stage", "place", "mine", "yours"];

export function clearDraft() {
  try { globalThis.sessionStorage?.removeItem(key); } catch { /* Storage disabled. */ }
}

export function draftFor(user) {
  try {
    const item = JSON.parse(globalThis.sessionStorage?.getItem(key) || "null");
    if (!item) return null;
    if (!user || user.id !== item.owner || user.slot !== item.slot ||
        Date.now() - item.time > 86400000) {
      clearDraft();
      return null;
    }
    return item;
  } catch { return null; }
}

export function saveDraft(user, form, note) {
  if (!user?.id) return false;
  const raw = (note?.id || note?.raw) && !note.fields;
  const values = Object.fromEntries((raw ? ["source"] : fields).map(name =>
    [name, form.elements[name].value]));
  try {
    globalThis.sessionStorage.setItem(key, JSON.stringify({
      owner: user.id, slot: user.slot, time: Date.now(), values, path: raw ? note.path : null
    }));
    return true;
  } catch { return false; }
}

export function fillDraft(form, item) {
  for (const name of item.path ? ["source"] : fields) {
    if (typeof item.values[name] === "string") form.elements[name].value = item.values[name];
  }
  form.elements.published.checked = false;
}
