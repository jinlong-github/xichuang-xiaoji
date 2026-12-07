import { mountSharedRoom, disposeSharedRoom } from "./room-controller.js";

export function newConsent() {
  return { share: [false, false], ai: [false, false] };
}

export function shared(record) {
  return record.share.every(Boolean);
}

export function searchable(record) {
  return shared(record) && record.ai.every(Boolean);
}

export function changeConsent(record, actor, purpose, allowed) {
  if (purpose === "ai" && !shared(record)) return;
  record[purpose][actor] = allowed;
  if (purpose === "share" && !allowed) record.ai.fill(false);
}

export function mountRoom(root, plan) { mountSharedRoom(root, plan); }

export function disposeRoom(root) { disposeSharedRoom(root); }
