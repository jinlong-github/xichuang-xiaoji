import { orderedAssets } from "./gallery-model.js";
import { previewPhotoURL } from "./photo-variant.js";
import { lifeNode, lifeLabel, lifeAction } from "./life-ui.js";

// The list is already newest first. Use only one note and one usable thumbnail.
export function celebrationSpotlight(notes) {
  for (const note of notes) {
    const asset = orderedAssets(note).find(value =>
      value.thumbnailBlob || value.blob || value.thumbnail || value.url);
    if (asset) return { note, asset };
  }
  return { note: notes[0], asset: undefined };
}

function makeSpotlight(note, asset, urls, open) {
  const preview = lifeNode("div", "date-celebration-feature");
  const copy = lifeNode("div", "date-celebration-copy");
  const date = lifeNode("time", "", note.date, true);
  date.dateTime = note.date;
  const title = lifeNode("h3", "", note.title, true);
  const read = lifeAction("打开这篇小记", "Read this memory", null, () => open(note));
  copy.append(date, title, read);
  if (asset) {
    const photo = lifeNode("img", "date-celebration-photo");
    photo.alt = "";
    photo.decoding = "async";
    photo.src = previewPhotoURL(asset, urls);
    photo.addEventListener("error", () => photo.remove(), { once: true });
    preview.append(photo);
  }
  preview.append(copy);
  return preview;
}

function makeEmpty(status, write, retry) {
  const empty = lifeNode("div", "date-celebration-empty");
  if (status === "loading") {
    empty.append(lifeLabel("p", "life-hint", "正在查找同日小记…", "Finding your memories…"));
  } else if (status === "unavailable") {
    empty.append(lifeLabel("p", "life-hint", "暂时未能加载小记。", "Could not load memories."),
      lifeAction("重试加载小记", "Retry loading memories", null, retry));
  } else {
    empty.append(lifeLabel("p", "life-hint",
      "这一天还没有小记，把今天写成第一篇吧。", "No memories for this date yet."));
    if (write) empty.append(lifeAction("写下今天的小记", "Write today's memory", null, write));
  }
  return empty;
}

export function mountDateCelebration(host, { open, write, retry }) {
  let previous;
  const urls = [];
  function clear() {
    previous = undefined;
    host.hidden = true;
    host.replaceChildren();
    urls.splice(0).forEach(url => URL.revokeObjectURL(url));
  }
  function show(matches, status, day, canWrite) {
    const { note, asset } = celebrationSpotlight(matches);
    const language = document.documentElement.lang;
    if (previous?.note === note && previous?.status === status && previous?.day === day &&
        previous?.canWrite === canWrite && previous?.language === language) return;
    clear();
    previous = { note, status, day, canWrite, language };
    const header = lifeLabel("p", "date-celebration-kicker", "今天，我们一起庆祝", "A day for us");
    const content = note && status === "ready" ? makeSpotlight(note, asset, urls, open) :
      makeEmpty(status, canWrite ? () => write(day) : null, retry);
    host.append(header, content);
    host.hidden = false;
  }
  return { show, clear };
}
