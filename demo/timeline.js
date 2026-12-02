import { memoryDate } from "./album-date.js";
import { element } from "./journal-view.js";
import { stageOf } from "./journey-data.js";
import { memoryImage, memoryExcerpt, openMemory } from "./memory-ui.js";
import { original } from "./language.js";

function memoryText(note, tag, text, className) {
  const value = element(tag, text, className);
  return note.voices ? value : original(value);
}

function cardCopy(note) {
  const copy = element("span", undefined, "axis-copy");
  const meta = element("span", undefined, "axis-meta");
  const date = element("time", memoryDate(note));
  date.dateTime = note.time ? note.date + "T" + note.time + ":00+08:00" : note.date;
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

function entry(note, urls) {
  const item = element("li", undefined, "axis-entry");
  const button = element("button", undefined, "axis-memory");
  button.type = "button";
  const picture = element("span", undefined, "axis-photo");
  const image = memoryImage(note, urls);
  if (note.photo) image.sizes = "(max-width: 46rem) 92vw, (max-width: 76rem) 44vw, 35rem";
  picture.append(image);
  button.append(picture, cardCopy(note));
  button.addEventListener("click", () => openMemory(note));
  item.append(button);
  return item;
}

function monthSection(month) {
  const section = element("section", undefined, "axis-month");
  const heading = element("header", undefined, "axis-month-heading");
  const count = element("span", undefined, "axis-count");
  heading.append(element("h3", month.replace("-", " / ")), count);
  const list = element("ol");
  section.append(heading, list);
  return { section, list, count, total: 0 };
}

export function drawTimeline(notes, urls) {
  const timeline = element("div", undefined, "memory-axis");
  let previous;
  let group;
  for (const note of notes) {
    const month = note.date.slice(0, 7);
    if (month !== previous) {
      group = monthSection(month);
      timeline.append(group.section);
      previous = month;
    }
    group.list.append(entry(note, urls));
    group.count.textContent = ++group.total + " 段回忆";
  }
  return timeline;
}
