import { findNotes } from "./markdown.js";
import { stageOf } from "./journey-data.js";
import { normalizeAlbumQuery, photoCount, matchesMemory } from "./gallery-model.js";

// One snapshot per visible source. Never keep an index for a previous identity.
export function timelineIndex(notes, translate) {
  const chapters = new Map();
  const years = new Set();
  const entries = findNotes(notes).map(note => {
    const stage = stageOf(note).id;
    const year = note.date.slice(0, 4);
    years.add(year);
    if (!chapters.has(stage)) chapters.set(stage, []);
    chapters.get(stage).push(note);
    return { note, year, stage, photos: photoCount(note) };
  });

  let last;
  function search({ query, stage, year, media, order } = {}) {
    const term = normalizeAlbumQuery(query);
    const key = JSON.stringify([term, stage, year, media, order]);
    if (key === last?.key) return last.items;
    const items = [];
    for (const entry of entries) {
      if (year && entry.year !== year) continue;
      if (stage && entry.stage !== stage) continue;
      if (media && Boolean(entry.photos) !== (media === "photos")) continue;
      if (!matchesMemory(entry, term, translate)) continue;
      items.push(entry.note);
    }
    if (order === "oldest") items.reverse();
    last = { key, items };
    return items;
  }
  return { notes, years: [...years], chapter: id => chapters.get(id) || [], search };
}
