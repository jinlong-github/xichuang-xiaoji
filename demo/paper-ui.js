import { original } from "./language.js";
import { memoryPage, replacePage } from "./pagination.js";
import { previewPhotoURL } from "./photo-variant.js";
import { originalPhotoURL, setSamplePhoto } from "./sample-photo.js";
import { voiceHeadings } from "./sample-data.js";
import { plateDate, memoryDate } from "./album-date.js";
import { drawNote } from "./journal-view.js";
import { orderedAssets, photoCount } from "./gallery-model.js";
import { mountAlbumFilter } from "./album-filter.js";
import { lifeLabel } from "./life-ui.js";
import { loadReaderPhoto, readerThumbnail } from "./reader-photo.js";

const dialog = document.querySelector("#reader");
const reader = document.querySelector("#reader-content");
const readerToolbar = dialog.querySelector(".reader-toolbar");
const compactPhotoReader = window.matchMedia("(max-width: 60rem) and (max-height: 34rem)");
const readerUrls = [];
const albumUrls = [];
let albumPage = 0, albumFilter, displayedAlbum;
let activePhoto, stopReadingPhoto, photoControls, photoSwipe;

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

function photoElement(note) {
  const el = node("img");
  el.alt = note.alt || note.title + "的配图";
  if (!note.voices) el.dataset.englishAlt = note.alt || "Photo: " + note.title;
  el.width = 1400;
  el.height = 933;
  return el;
}

function photo(note, size, lazy = false) {
  const el = photoElement(note);
  if (lazy) el.loading = "lazy";
  if (note.photo) setSamplePhoto(el, note.photo, size);
  else el.src = previewPhotoURL(orderedAssets(note)[0], albumUrls);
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

function clearReaderPhotos() {
  photoControls?.remove();
  photoControls = undefined;
  stopReadingPhoto?.();
  stopReadingPhoto = undefined;
  readerUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
}

export function openNote(note) {
  activePhoto = undefined;
  clearReaderPhotos();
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
  activePhoto = undefined;
  if (dialog.open) dialog.close();
  clearReaderPhotos();
  reader.replaceChildren();
}

function originalURL(note, asset) {
  if (note.photo) return originalPhotoURL(note.photo);
  if (!asset.blob) return asset.url;
  const url = URL.createObjectURL(asset.blob);
  readerUrls.push(url);
  return url;
}

function originalLink(url) {
  const link = lifeLabel("a", "button secondary", "打开原图", "Open original");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
}

function photoNavigation(note, index) {
  const count = photoCount(note);
  const controls = node("div", "", "photo-navigation");
  if (count < 2) return controls;
  const previous = lifeLabel("button", "text-button", "上一张", "Previous");
  const next = lifeLabel("button", "text-button", "下一张", "Next");
  previous.type = next.type = "button";
  previous.dataset.photoStep = "-1";
  next.dataset.photoStep = "1";
  previous.disabled = index === 0;
  next.disabled = index + 1 >= count;
  previous.onclick = () => openPhoto(note, index - 1, -1);
  next.onclick = () => openPhoto(note, index + 1, 1);
  const status = node("span", (index + 1) + " / " + count);
  status.dataset.photoPosition = "";
  status.setAttribute("aria-live", "polite");
  status.setAttribute("translate", "no");
  controls.append(previous, status, next);
  return controls;
}

function photoText(tag, value, className, note) {
  const label = node(tag, value, className);
  return note.voices ? label : original(label);
}

function photoDetails(parent, note) {
  if (note.place && note.place !== note.title) {
    parent.append(photoText("span", note.place, "album-place", note));
  }
}

function placePhotoNavigation() {
  if (!photoControls?.firstElementChild) return;
  const parent = compactPhotoReader.matches ? readerToolbar : reader;
  if (photoControls.parentElement === parent) return;
  const focused = photoControls.contains(document.activeElement) ? document.activeElement : null;
  if (parent === readerToolbar) parent.prepend(photoControls);
  else reader.querySelector(".photo-caption").before(photoControls);
  focused?.focus({ preventScroll: true });
}

compactPhotoReader.addEventListener("change", placePhotoNavigation);

function focusPhotoStep(step) {
  const preferred = photoControls.querySelector('[data-photo-step="' + step + '"]:not(:disabled)');
  const target = preferred || photoControls.querySelector("[data-photo-step]:not(:disabled)");
  if (!target) return;
  target.focus({ preventScroll: true });
  if (photoControls.parentElement === reader) {
    target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  }
}

function openPhoto(note, index = 0, step = 0) {
  if (index < 0 || index >= photoCount(note)) return;
  clearReaderPhotos();
  activePhoto = { note, index };
  const asset = orderedAssets(note)[index];
  const originalSrc = originalURL(note, asset);
  const heading = photoText("h2", note.title, "", note);
  const links = node("div", "", "row");
  links.append(originalLink(originalSrc), action("读当天的小记", () => openNote(note), "button"));
  const caption = node("div", "", "photo-caption");
  const label = note.voices ? " · 虚构配图" : note.published ? " · 公开记录" : " · 私密记录";
  caption.append(node("p", memoryDate(note) + label, "dateline"), heading);
  photoDetails(caption, note);
  caption.append(links);
  const image = note.photo ? photo(note, readerSize) : photoElement(note);
  photoControls = photoNavigation(note, index);
  reader.replaceChildren(image, photoControls, caption);
  placePhotoNavigation();
  const subject = note.title;
  showReader(subject + "的照片", "photo", note.voices ? undefined : "Photo: " + subject);
  if (!note.photo) stopReadingPhoto = loadReaderPhoto(image, readerThumbnail(asset, readerUrls),
    originalSrc, () => photoElement(note));
  if (step) focusPhotoStep(step);
}

function drawAlbum(reusePage = false) {
  const view = memoryPage(albumFilter.visible(), albumPage);
  albumPage = view.page;
  // A filter can update the count without changing this page or its pagination.
  if (reusePage && displayedAlbum?.page === view.page && displayedAlbum.pages === view.pages &&
      displayedAlbum.items.length === view.items.length &&
      view.items.every((note, index) => note === displayedAlbum.items[index])) return;
  displayedAlbum = view;
  albumUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
  const gallery = node("div", "", "album-grid");
  view.items.forEach(note => {
    const button = action("", () => openPhoto(note), "album-card");
    const text = node("span", "", "album-copy");
    text.append(photoText("span", note.title, "album-title", note),
      node("span", memoryDate(note), "dateline"));
    photoDetails(text, note);
    if (photoCount(note) > 1) text.append(lifeLabel("span", "album-photo-count",
      photoCount(note) + " 张照片", photoCount(note) + " photos"));
    button.append(photo(note, albumSize, true), text);
    button.setAttribute("aria-label", "查看" + note.title + "的照片");
    if (!note.voices) button.dataset.englishLabel = "View photo: " + note.title;
    gallery.append(button);
  });
  if (!view.total) gallery.append(lifeLabel("p", "empty", "没有符合条件的照片。",
    "No matching photos."));
  replacePage(document.querySelector("#album-list"), gallery, view, page => {
    albumPage = page;
    drawAlbum();
  });
}

export function renderAlbum(notes) {
  albumFilter ||= mountAlbumFilter(document.querySelector("#album-list"), () => {
    albumPage = 0;
    drawAlbum(true);
  });
  albumFilter.set(notes);
  drawAlbum();
}

window.addEventListener("journal:language", () => {
  if (!albumFilter) return;
  albumFilter.language();
  drawAlbum();
  if (activePhoto && dialog.open && dialog.dataset.view === "photo") {
    openPhoto(activePhoto.note, activePhoto.index);
  }
});

dialog.addEventListener("keydown", event => {
  if (!activePhoto || dialog.dataset.view !== "photo" ||
    !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  const step = event.key === "ArrowLeft" ? -1 : 1;
  const inControls = event.target.matches("[data-photo-step]");
  openPhoto(activePhoto.note, activePhoto.index + step, inControls ? step : 0);
});


function finishPhotoSwipe(event) {
  const start = photoSwipe;
  photoSwipe = null;
  if (!start || event.touches.length || activePhoto !== start.photo || !dialog.open ||
      (window.visualViewport?.scale || 1) > 1 || Math.abs(dialog.scrollTop - start.scroll) > 4) return;
  const touch = Array.from(event.changedTouches).find(item => item.identifier === start.id);
  if (!touch) return;
  const dx = touch.clientX - start.x, dy = touch.clientY - start.y;
  if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  openPhoto(activePhoto.note, activePhoto.index + (dx < 0 ? 1 : -1));
}

dialog.addEventListener("touchstart", event => {
  photoSwipe = null;
  const touch = event.touches[0];
  if (event.touches.length !== 1 || dialog.dataset.view !== "photo" ||
      !activePhoto || photoCount(activePhoto.note) < 2 ||
      !event.target.matches("#reader-content > img") || (window.visualViewport?.scale || 1) > 1) return;
  photoSwipe = { id: touch.identifier, x: touch.clientX, y: touch.clientY,
    scroll: dialog.scrollTop, photo: activePhoto };
  // Listen on the starting image even if the original later replaces its thumbnail.
  event.target.addEventListener("touchend", finishPhotoSwipe, { once: true, passive: true });
}, { passive: true });
dialog.addEventListener("touchcancel", () => { photoSwipe = null; }, { passive: true });

dialog.querySelector(".reader-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right
    || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});

dialog.addEventListener("close", () => {
  if (dialog.open) return;
  activePhoto = undefined;
  photoSwipe = null;
  reader.replaceChildren();
  delete dialog.dataset.englishLabel;
  dialog.setAttribute("aria-label", "阅读回忆");
  clearReaderPhotos();
});
