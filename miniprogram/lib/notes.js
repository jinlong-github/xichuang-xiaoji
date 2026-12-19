const api = require("./transport");
const sample = require("./sample");
const { findNotes } = require("./shared/markdown");
let version = 0;

async function list(cursor, query) {
  if (!api.connected) return { notes: findNotes(sample, query), nextCursor: null };
  const params = ["q=" + encodeURIComponent(query || "")];
  if (cursor) params.push("cursor=" + encodeURIComponent(cursor));
  return api.request("/notes?" + params.join("&"));
}
async function get(id) {
  if (!api.connected) {
    const note = sample.find(item => item.id === id);
    if (!note) throw Error("找不到这篇示例。");
    return note;
  }
  return (await api.request("/notes/" + encodeURIComponent(id))).note;
}
function remove(note) {
  return api.request("/notes/" + encodeURIComponent(note.id), {
    method: "DELETE", data: { revision: note.revision }
  }).then(result => { version++; return result; });
}
function saved() { version++; }
function changed() { return version; }
function excerpt(note) {
  return (note.excerpt || note.fields?.mine || note.body || "").replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/^#+\s*/gm, "").trim().slice(0, 90);
}
function card(note) {
  const { id, title, date, place, published, assets } = note;
  return { id, title, date, place, published, assets, excerpt: excerpt(note) };
}
module.exports = { list, get, remove, saved, changed, excerpt, card };
