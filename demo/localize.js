import { english } from "./language.js";

const originals = new WeakMap();
const attributes = ["aria-label", "alt", "title", "placeholder"];
const excluded = "script,style,textarea,noscript,[translate=no],#offline-album";
const observerOptions = { subtree: true, childList: true, characterData: true,
  attributes: true, attributeFilter: attributes };

function replace(node, key, current, write) {
  if (!current || !current.trim()) return;
  const records = originals.get(node);
  const last = records?.get(key);
  const source = current === last?.result ? last.source : current;
  let result = source;
  if (document.documentElement.lang === "en") {
    const authored = key === "text" ? node.parentElement?.dataset.englishText :
      key === "aria-label" ? node.dataset.englishLabel :
      key === "alt" ? node.dataset.englishAlt : undefined;
    const translated = authored ?? english(source.trim());
    result = source.replace(source.trim(), () => translated);
  }
  if (result === current) return;
  if (!records) originals.set(node, new Map());
  originals.get(node).set(key, { source, result });
  write(result);
}

function visit(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    if (!node.parentElement?.closest(excluded)) {
      replace(node, "text", node.data, value => { node.data = value; });
    }
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE || node.closest(excluded)) return;
  for (const name of attributes) {
    replace(node, name, node.getAttribute(name), value => node.setAttribute(name, value));
  }
  if (node.matches('meta[name="description"]')) {
    replace(node, "content", node.content, value => { node.content = value; });
  }
  for (const child of node.childNodes) visit(child);
}

export function watchLanguage() {
  const observer = new MutationObserver(records => {
    if (document.documentElement.lang !== "en") return;
    const nodes = new Set();
    for (const record of records) {
      if (record.type === "childList") record.addedNodes.forEach(node => nodes.add(node));
      else nodes.add(record.target);
    }
    for (const node of nodes) if (node.isConnected) visit(node);
  });
  observer.observe(document.documentElement, observerOptions);
  return () => visit(document.documentElement);
}
