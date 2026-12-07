import { element } from "./journal-view.js";
import { openNote } from "./paper-ui.js";
import { setSamplePhoto } from "./sample-photo.js";
import { previewPhotoURL } from "./photo-variant.js";

export function openMemory(note) { openNote(note); }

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
    picture.src = previewPhotoURL(asset, urls);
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

