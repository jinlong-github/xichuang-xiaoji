const api = require("./api");
const sample = require("./sample");
const { findNotes } = require("./shared/markdown");

let scope = "";
let rows = new Map();
let generation = 0;

function reset(next) {
  scope = next;
  rows = new Map();
  generation++;
}

async function list() {
  const active = api.token();
  if (!active) {
    reset("");
    return api.connected ? [] : findNotes(sample);
  }
  if (active !== scope) reset(active);
  const current = ++generation;
  const result = new Map();
  const seen = new Set();
  let cursor = null;
  do {
    const query = cursor ? "?cursor=" + encodeURIComponent(cursor) : "";
    const page = await api.request("/notes" + query);
    for (const note of page.notes) result.set(note.id, note);
    cursor = page.nextCursor;
    if (cursor && (typeof cursor !== "string" || seen.has(cursor))) throw Error("分页响应无效。");
    seen.add(cursor);
  } while (cursor);
  if (current !== generation || active !== api.token()) throw Error("列表已变化，请刷新。");
  rows = result;
  return findNotes([...rows.values()]);
}

function get(id) {
  if (!api.connected) return sample.find(note => note.id === id);
  return api.token() && api.token() === scope ? rows.get(id) : undefined;
}

function displayBody(body) {
  return body.replace(/!\[[^\]\n]*\]\([^\n]*?\)/g, "").trim();
}

function remove(note) {
  return api.request("/notes/" + encodeURIComponent(note.id), {
    method: "DELETE", data: { revision: note.revision }
  });
}
module.exports = { list, get, reset, displayBody, findNotes, remove };
