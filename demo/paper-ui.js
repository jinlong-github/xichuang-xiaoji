import { originalPhotoURL, setSamplePhoto } from "./sample-photo.js";
import { voiceHeadings } from "./sample-data.js";

const dialog = document.querySelector("#reader");
const reader = document.querySelector("#reader-content");

const readerSize = "(max-width: 46rem) 90vw, 41rem";
const albumSize = [
  "(max-width: 30rem) 91vw", "(max-width: 50rem) 45vw", "(max-width: 86rem) 30vw", "25rem"
].join(", ");
const entrySize = "(max-width: 36rem) 6rem, (max-width: 86rem) 16vw, 14rem";

function node(tag, value, className) {
  const el = document.createElement(tag);
  if (value) el.textContent = value;
  if (className) el.className = className;
  return el;
}

function photo(note, size = readerSize) {
  const el = node("img");
  el.alt = note.alt;
  el.width = 1400;
  el.height = 933;
  if (size !== readerSize) el.loading = "lazy";
  setSamplePhoto(el, note.photo, size);
  return el;
}

function action(label, callback, className) {
  const button = node("button", label, className);
  button.type = "button";
  button.addEventListener("click", callback);
  return button;
}

function showReader(title) {
  dialog.setAttribute("aria-label", title);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector(".reader-close").focus({preventScroll: true});
}

export function openNote(note) {
  const body = node("article", "", "story-text");
  body.append(node("p", "虚构手记 · " + note.date + " · " + note.place, "dateline"));
  body.append(node("h2", note.title), photo(note));
  note.voices.forEach((voice, index) => {
    body.append(node("h3", voiceHeadings[index]), node("p", voice));
  });
  reader.replaceChildren(body);
  showReader(note.title);
}

function openPhoto(note) {
  const fullSize = node("a", "打开原图", "button secondary");
  fullSize.href = originalPhotoURL(note.photo);
  fullSize.target = "_blank";
  fullSize.rel = "noopener";
  const heading = node("h2", note.place);
  const links = node("div", "", "row");
  links.append(fullSize, action("读当天的小记", () => openNote(note), "button"));
  const caption = node("div", "", "photo-caption");
  caption.append(node("p", note.date + " · 虚构配图", "dateline"), heading, links);
  reader.replaceChildren(photo(note), caption);
  showReader(note.place + "的照片");
}

export function renderAlbum(notes) {
  const gallery = node("div", "", "album-grid");
  notes.forEach(note => {
    const button = action("", () => openPhoto(note), "album-card");
    const text = node("span", "", "album-copy");
    text.append(node("span", note.place, "album-title"), node("span", note.date, "dateline"));
    button.append(photo(note, albumSize), text);
    button.setAttribute("aria-label", "查看" + note.place + "的照片");
    gallery.append(button);
  });
  document.querySelector("#album").replaceChildren(gallery);
}

function entry(note) {
  const item = node("li");
  const button = action("", () => openNote(note), "entry");
  const date = node("time", note.date.replaceAll("-", "."), "entry-date");
  date.dateTime = note.date;
  const text = node("span", "", "entry-copy");
  text.append(node("span", note.title, "entry-title"), node("span", note.excerpt, "entry-line"));
  const tags = [note.place, ...note.tags].join(" · ");
  text.append(node("span", tags, "entry-place"));
  button.append(date, text, photo(note, entrySize));
  item.append(button);
  return item;
}

export function renderTimeline(notes, query) {
  const timeline = document.querySelector("#timeline");
  const count = notes.length;
  document.querySelector("#matches").textContent = query ? "找到 " + count + " 篇小记" : "";
  if (!count) {
    const empty = node("p", "没找到这篇小记。可以换一个日期、地名或原文里的词。", "empty");
    timeline.replaceChildren(empty);
    return;
  }
  const list = node("ul", "", "entries");
  list.append(...notes.map(entry));
  timeline.replaceChildren(list);
}

dialog.querySelector(".reader-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right
    || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});
