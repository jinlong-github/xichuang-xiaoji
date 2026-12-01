import { memoryDate } from "./album-date.js";
import { element } from "./journal-view.js";
import { stageOf } from "./journey-data.js";
import { openMemory } from "./memory-ui.js";
import { original } from "./language.js";

function entry(note) {
  const item = element("li", undefined, "axis-entry");
  const button = element("button", undefined, "axis-memory");
  button.type = "button";
  const date = element("time", memoryDate(note));
  date.dateTime = note.time ? note.date + "T" + note.time + ":00+08:00" : note.date;
  const title = element("strong", note.title);
  const place = element("span", note.place);
  if (!note.voices) { original(title); original(place); }
  button.append(date, title, element("small", stageOf(note).label));
  if (note.place) button.append(place);
  button.addEventListener("click", () => openMemory(note));
  item.append(button);
  return item;
}

export function drawTimeline(notes) {
  const timeline = element("div", undefined, "memory-axis");
  let previous;
  let list;
  for (const note of notes) {
    const month = note.date.slice(0, 7);
    if (month !== previous) {
      const section = element("section", undefined, "axis-month");
      list = element("ol");
      section.append(element("h3", month), list);
      timeline.append(section);
      previous = month;
    }
    list.append(entry(note));
  }
  return timeline;
}
