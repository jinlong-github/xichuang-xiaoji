import { original } from "./language.js";
import { memoryPage, replacePage } from "./pagination.js";
import { previewPhotoURL } from "./photo-variant.js";
import { originalPhotoURL, setSamplePhoto } from "./sample-photo.js";
import { voiceHeadings } from "./sample-data.js";
import { plateDate, memoryDate } from "./album-date.js";
import { drawNote } from "./journal-view.js";

const dialog = document.querySelector("#reader");
const reader = document.querySelector("#reader-content");
const readerUrls = [];
const albumUrls = [];
let albumEntries = [], albumPage = 0;

const readerSize = "(max-width: 46rem) 90vw, 41rem";
const sheetSize = "(max-width: 51.99rem) 92vw, (max-width: 70rem) 41vw, 28rem";
const albumSize = [
  "(max-width: 30rem) 91vw", "(max-width: 50rem) 45vw", "(max-width: 86rem) 30vw", "25rem"
].join(", ");

function node(tag, value, className) {
  const el = document.createElement(tag);
  if (value) el.textContent = value;
  if (className) el.className = className;
  return el;
}

function photo(note, size = readerSize, lazy = false, urls = readerUrls) {
  const el = node("img");
  el.alt = note.alt || note.title + "的配图";
  if (!note.voices) el.dataset.englishAlt = note.alt || "Photo: " + note.title;
  el.width = 1400;
  el.height = 933;
  if (lazy) el.loading = "lazy";
  if (note.photo) setSamplePhoto(el, note.photo, size);
  else {
    const asset = note.assets[0];
    if (lazy) el.src = previewPhotoURL(asset, urls);
    else {
      el.src = asset.blob ? URL.createObjectURL(asset.blob) : asset.url;
      if (asset.blob) urls.push(el.src);
    }
  }
  return el;
}

function action(label, callback, className) {
  const button = node("button", label, className);
  button.type = "button";
  button.addEventListener("click", callback);
  return button;
}

function showReader(title, view, englishLabel) {
  if (englishLabel !== undefined) dialog.dataset.englishLabel = englishLabel;
  else delete dialog.dataset.englishLabel;
  dialog.dataset.view = view;
  dialog.setAttribute("aria-label", title);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector(".reader-close").focus({preventScroll: true});
}

function storyPlate(note) {
  const plate = node("figure", "", "story-plate");
  const caption = node("figcaption");
  caption.append(plateDate(note.date, note.time));
  if (note.place) caption.append(node("span", note.place, "story-place"));
  plate.append(photo(note, sheetSize), caption);
  return plate;
}

function storyCopy(note) {
  const copy = node("div", "", "story-copy");
  const heading = node("header", "", "story-heading");
  heading.append(node("p", "虚构手记"), node("h2", note.title));
  copy.append(heading);
  voiceHeadings.forEach((label, index) => {
    const value = note.voices[index];
    if (!value?.trim()) return;
    const section = node("section", "", index === 2 ? "story-postscript" : "story-voice");
    if (index < 2) section.dataset.voice = String(index);
    section.append(node("h3", label), node("p", value));
    copy.append(section);
  });
  return copy;
}

export function openNote(note) {
  readerUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
  if (!note.voices) {
    reader.replaceChildren();
    drawNote(reader, note, readerUrls);
    showReader(note.title, "personal", note.title);
    return;
  }
  const sheet = node("article", "", "story-sheet");
  sheet.append(storyPlate(note), storyCopy(note));
  reader.replaceChildren(sheet);
  showReader(note.title, "note");
}

export function closeReader() {
  if (dialog.open) dialog.close();
  readerUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
  reader.replaceChildren();
}

function openPhoto(note) {
  readerUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
  const fullSize = node("a", "打开原图", "button secondary");
  const asset = note.assets?.[0];
  fullSize.href = note.photo ? originalPhotoURL(note.photo) : asset.url;
  if (asset?.blob) {
    fullSize.href = URL.createObjectURL(asset.blob);
    readerUrls.push(fullSize.href);
  }
  fullSize.target = "_blank";
  fullSize.rel = "noopener";
  const heading = node("h2", note.place || note.title);
  if (!note.voices) original(heading);
  const links = node("div", "", "row");
  links.append(fullSize, action("读当天的小记", () => openNote(note), "button"));
  const caption = node("div", "", "photo-caption");
  const label = note.voices ? " · 虚构配图" : note.published ? " · 公开记录" : " · 私密记录";
  caption.append(node("p", memoryDate(note) + label, "dateline"), heading, links);
  reader.replaceChildren(photo(note), caption);
  const subject = note.place || note.title;
  showReader(subject + "的照片", "photo", note.voices ? undefined : "Photo: " + subject);
}

function drawAlbum() {
  albumUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
  const gallery = node("div", "", "album-grid");
  const view = memoryPage(albumEntries, albumPage);
  albumPage = view.page;
  view.items.forEach(note => {
    const button = action("", () => openPhoto(note), "album-card");
    const text = node("span", "", "album-copy");
    const name = node("span", note.place || note.title, "album-title");
    text.append(note.voices ? name : original(name),
      node("span", memoryDate(note), "dateline"));
    button.append(photo(note, albumSize, true, albumUrls), text);
    button.setAttribute("aria-label", "查看" + (note.place || note.title) + "的照片");
    if (!note.voices) button.dataset.englishLabel = "View photo: " + (note.place || note.title);
    gallery.append(button);
  });
  replacePage(document.querySelector("#album"), gallery, view, page => {
    albumPage = page;
    drawAlbum();
  });
}

export function renderAlbum(notes) {
  albumEntries = notes.filter(note => note.photo || note.assets?.length);
  drawAlbum();
}


dialog.querySelector(".reader-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right
    || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});

dialog.addEventListener("close", () => {
  if (dialog.open) return;
  reader.replaceChildren();
  delete dialog.dataset.englishLabel;
  dialog.setAttribute("aria-label", "阅读回忆");
  readerUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
});
