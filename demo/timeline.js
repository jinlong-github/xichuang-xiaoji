import { memoryDate } from "./album-date.js";
import { element } from "./journal-view.js";
import { stageOf } from "./journey-data.js";
import { memoryImage, memoryExcerpt, openMemory } from "./memory-ui.js";
import { original } from "./language.js";
import { timelineMonths } from "./timeline-model.js";

export function memoryText(note, tag, text, className) {
  const value = element(tag, text, className);
  return note.voices ? value : original(value);
}

function cardCopy(note) {
  const copy = element("span", undefined, "axis-copy");
  const meta = element("span", undefined, "axis-meta");
  const label = note.date.slice(5) + (note.time ? " · " + note.time : "");
  const date = element("time", label);
  date.dateTime = note.time ? note.date + "T" + note.time + ":00+08:00" : note.date;
  date.title = memoryDate(note);
  date.setAttribute("aria-label", memoryDate(note));
  meta.append(date, element("span", stageOf(note).label, "axis-stage"));
  const footer = element("span", undefined, "axis-footer");
  if (note.place) footer.append(memoryText(note, "span", note.place, "axis-place"));
  footer.append(element("span", "翻开回忆", "axis-open"));
  copy.append(meta, memoryText(note, "strong", note.title, "axis-title"));
  const excerpt = memoryExcerpt(note);
  if (excerpt) copy.append(memoryText(note, "span", excerpt, "axis-excerpt"));
  copy.append(footer);
  return copy;
}

function entry(event, urls) {
  const { note, side, number } = event;
  const item = element("li", undefined, "axis-entry");
  item.dataset.side = side;
  item.dataset.stage = stageOf(note).id;
  const node = element("span", "♥", "axis-node");
  node.setAttribute("aria-hidden", "true");
  const chapter = element("span", String(number).padStart(2, "0"), "axis-number");
  chapter.setAttribute("aria-hidden", "true");
  chapter.setAttribute("translate", "no");
  const button = element("button", undefined, "axis-memory");
  button.type = "button";
  const hasPhoto = Boolean(note.photo || note.assets?.length);
  button.dataset.media = hasPhoto ? "photo" : "text";
  button.dataset.noteId = note.id;
  if (hasPhoto) {
    const picture = element("span", undefined, "axis-photo memory-frame");
    const image = memoryImage(note, urls);
    if (note.photo) image.sizes = "(max-width: 23rem) 75vw, 17rem";
    picture.append(image, chapter);
    button.append(picture);
  } else button.append(chapter);
  button.append(cardCopy(note));
  button.addEventListener("click", () => openMemory(note));
  item.append(node, button);
  return item;
}

function monthSection(group, urls) {
  const { month, events } = group;
  const section = element("section", undefined, "axis-month");
  const heading = element("header", undefined, "axis-month-heading");
  const badge = element("div", undefined, "axis-month-badge");
  const date = element("h3", month.replace("-", " / "));
  date.setAttribute("translate", "no");
  const count = element("span", events.length + " 段回忆", "axis-count");
  count.dataset.englishText = events.length + (events.length === 1 ? " memory" : " memories");
  badge.append(date, count);
  heading.append(badge);
  const list = element("ol");
  list.start = events[0].number;
  list.append(...events.map(event => entry(event, urls)));
  section.append(heading, list);
  return section;
}

export function drawTimeline(notes, urls, offset = 0, more = false) {
  const timeline = element("div", undefined, "memory-axis");
  timeline.append(...timelineMonths(notes, offset).map(group => monthSection(group, urls)));
  if (notes.length && !more) {
    const ending = element("div", undefined, "axis-ending");
    const label = element("span", "故事还在继续 ♡");
    label.dataset.englishText = "Our story continues ♡";
    ending.append(label);
    timeline.append(ending);
  }
  return timeline;
}
