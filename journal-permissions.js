import { can, canReadPrivate } from "./access.js";
import { permissionLabel } from "./permissions.js";

function photosChanged(before = [], after = []) {
  if (before.length !== after.length) return true;
  return after.some(asset => !before.some(old => old.path === asset.path &&
    (asset.id ? asset.id === old.id : asset.blob === old.blob && !old.id)));
}

export function noteRequirements(action, previous, next) {
  if (action === "delete") {
    return ["notesDelete", ...(previous?.assets?.length ? ["photosManage"] : []),
      ...(previous?.published ? ["notesPublish"] : [])];
  }
  const required = [previous?.id ? "notesEdit" : "notesCreate"];
  if (previous?.published || next?.published) required.push("notesPublish");
  if (photosChanged(previous?.assets, next?.assets)) required.push("photosManage");
  return required;
}

export function canNoteAction(action, previous, next = previous, allows = can) {
  return noteRequirements(action, previous, next).every(allows);
}

export function requireNoteAction(action, previous, next, allows = can) {
  const missing = noteRequirements(action, previous, next).find(key => !allows(key));
  if (missing) throw new Error("当前缺少“" + permissionLabel(missing) + "”权限。");
}

export function requireCollectionAccess() {
  if (!canReadPrivate()) throw new Error("当前无权打开成员书桌，请重新检查账户。");
}
