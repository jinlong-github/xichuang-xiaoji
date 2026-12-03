const modeKey = "xichuang-preview-mode-v1";
const slotKey = "xichuang-preview-slot-v1";
const slots = ["longlong", "jingjing"];
const pageModes = new WeakMap();
let fallbackSlot = slots[0];

function stored(key) {
  try { return globalThis.sessionStorage?.getItem(key); } catch { return null; }
}

function remember(key, value) {
  try { globalThis.sessionStorage?.setItem(key, value); } catch { /* Current page only. */ }
}

function chooseMode(location, data) {
  if (data?.devPreview !== "true" || data.offline === "true" ||
    location?.protocol === "file:") return false;
  // Static deployment has no account server. Even an account query stays local.
  if (data.staticPreview === "true") return true;
  const mode = new URLSearchParams(location?.search || "").get("mode");
  if (["account", "demo"].includes(mode)) {
    remember(modeKey, mode);
    return mode === "demo";
  }
  const hash = location?.hash || "";
  if (hash.startsWith("#account?") && new URLSearchParams(hash.split("?")[1]).has("invite")) {
    remember(modeKey, "account");
    return false;
  }
  return stored(modeKey) !== "account";
}

// The transport cannot change during the lifetime of a page, even if its hash changes.
export function previewMode() {
  const doc = globalThis.document;
  if (!doc) return false;
  if (!pageModes.has(doc)) {
    pageModes.set(doc, chooseMode(globalThis.location, doc.documentElement?.dataset));
  }
  return pageModes.get(doc);
}

export function previewSlot() {
  const value = stored(slotKey);
  return slots.includes(value) ? value : fallbackSlot;
}

export function selectPreviewSlot(value) {
  if (!slots.includes(value)) return;
  fallbackSlot = value;
  remember(slotKey, value);
}

export function previewSession(slot) {
  const active = slots.includes(slot) ? slot : slots[0];
  return { authenticated: true, user: { id: "preview:" + active, slot: active, role: "member" },
    canReadPrivate: true, canWrite: true, canAdmin: false, permissions: {
      notesCreate: true, notesEdit: true, notesDelete: true, photosManage: true,
      anniversaryManage: true, notesPublish: true
    } };
}
