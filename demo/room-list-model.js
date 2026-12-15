import { memoryPage } from "./pagination.js";

const normalize = value => String(value || "").normalize("NFKC").toLowerCase().trim();

function match(item, query, field) {
  const search = normalize(query);
  return !search || [item.title, item[field]].some(value => normalize(value).includes(search));
}

export function filterWishes(items, query, filter) {
  return items.filter(item => match(item, query, "detail") &&
    (filter === "all" || (filter === "done" ? item.done : !item.done)))
    .sort((a, b) => Number(a.done) - Number(b.done));
}

export function filterLetters(items, query, filter) {
  return items.filter(item => match(item, query, "message") &&
    (filter === "all" || (filter === "read" ? Boolean(item.readAt) : !item.readAt)));
}

export function roomPage(items, page) {
  return memoryPage(items, page, 12);
}

export function replyTitle(title) {
  const value = /^Re: /i.test(title) ? title : "Re: " + title;
  return value.slice(0, 120).replace(/[\uD800-\uDBFF]$/u, "");
}

export function roomSignature(items) {
  return JSON.stringify(items.map(item => [item.id, item.revision, item.direction]));
}
