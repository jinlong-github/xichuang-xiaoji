import { can } from "./access.js";
import { sharedText } from "./shared-channel.js";

export function lifeNode(tag, className, value, original = false) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (value != null) el.textContent = value;
  if (original) el.setAttribute("translate", "no");
  return el;
}

export function lifePhrase(cn, en) {
  return document.documentElement.lang === "en" ? en : cn;
}

export function lifeLabel(tag, className, cn, en) {
  const el = lifeNode(tag, className);
  sharedText(el, cn, en);
  return el;
}

export function lifeAction(cn, en, action, callback) {
  const button = lifeLabel("button", "text-button", cn, en);
  button.type = "button";
  if (action) button.dataset.planAction = action;
  button.addEventListener("click", callback);
  return button;
}

export function lifeAllowed(meta, permission) {
  return Boolean(meta?.member && meta.fresh && !meta.busy && can(permission));
}

export function lifeNotice(node, meta, fallback) {
  sharedText(node, ...(meta.message || (meta.busy && !meta.fresh ?
    ["正在同步…", "Syncing…"] : fallback)));
}
