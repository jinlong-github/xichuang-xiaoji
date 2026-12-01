import { element, drawNote } from "./journal-view.js";
import { openNote, closeReader } from "./paper-ui.js";
import { setSamplePhoto } from "./sample-photo.js";
import { accessState, canReadPrivate } from "./access.js";

const localUrls = [];
const dialog = document.querySelector("#reader");
let readerIdentity = accessState().user?.id;
let readerPrivateAccess = canReadPrivate();
dialog.addEventListener("close", () => {
  localUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
});

export function openMemory(note) {
  if (note.voices) return openNote(note);
  localUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
  const content = document.querySelector("#reader-content");
  content.replaceChildren();
  drawNote(content, note, localUrls);
  dialog.dataset.view = "personal";
  dialog.dataset.englishLabel = note.title;
  dialog.setAttribute("aria-label", note.title);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector(".reader-close").focus({ preventScroll: true });
}

export function memoryExcerpt(note) {
  if (note.excerpt) return note.excerpt;
  const text = note.fields?.mine || note.fields?.yours || note.body;
  return text.split("\n").filter(line => line.trim() && !line.startsWith("#"))
    .join(" ").replace(/!\[[^\]]*\]\([^)]*\)/g, "").slice(0, 88);
}

export function memoryImage(note, urls, lazy = true) {
  const picture = element("img");
  picture.alt = note.alt || note.title + "的配图";
  if (!note.voices) picture.dataset.englishAlt = note.alt || "Photo: " + note.title;
  picture.width = 1400;
  picture.height = 933;
  if (lazy) picture.loading = "lazy";
  if (note.photo) {
    setSamplePhoto(picture, note.photo, "(max-width: 42rem) 88vw, 34vw");
  } else if (note.assets?.length) {
    const asset = note.assets[0];
    const url = asset.blob ? URL.createObjectURL(asset.blob) : asset.url;
    if (asset.blob) urls.push(url);
    picture.src = url;
  } else {
    const blank = element("div", "♡", "memory-placeholder");
    blank.setAttribute("aria-label", "文字回忆");
    return blank;
  }
  picture.addEventListener("error", () => {
    picture.replaceWith(element("div", "照片暂时无法显示", "memory-placeholder"));
  }, { once: true });
  return picture;
}

window.addEventListener("access:changed", () => {
  const identity = accessState().user?.id;
  const readable = canReadPrivate();
  if (identity === readerIdentity && readable === readerPrivateAccess) return;
  readerIdentity = identity;
  readerPrivateAccess = readable;
  localUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
  closeReader();
});
