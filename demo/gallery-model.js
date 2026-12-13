// Stored photo order comes from the Markdown references, not database row order.
export function orderedAssets(note) {
  const assets = note.assets || [];
  const byPath = new Map(assets.map(asset => [asset.path, asset]));
  const ordered = [];
  for (const photo of note.photos || []) {
    if (!byPath.has(photo.path)) continue;
    ordered.push(byPath.get(photo.path));
    byPath.delete(photo.path);
  }
  return [...ordered, ...byPath.values()];
}

export function photoCount(note) {
  return note.photo ? 1 : (note.assets || []).length;
}

export function normalizeAlbumQuery(value) {
  return String(value ?? "").normalize("NFKC").trim().toLocaleLowerCase();
}

function searchableFields(note, translateSample) {
  const fields = [note.title, note.date, note.time, note.place, ...(note.tags || []),
    note.body, note.excerpt, ...(note.voices || [])];
  if (note.voices && translateSample) {
    const sample = [note.title, note.place, ...(note.tags || []), note.excerpt, ...note.voices];
    fields.push(...sample.filter(value => typeof value === "string").map(translateSample));
  }
  // Normalize once per record, with a boundary so queries cannot span two fields.
  return normalizeAlbumQuery(fields.join("\0"));
}

export function matchesMemory(entry, term, translateSample) {
  if (!term) return true;
  if (term.includes("\0")) return false;
  entry.text ??= searchableFields(entry.note, translateSample);
  return entry.text.includes(term);
}

export function createAlbumIndex(notes, translateSample) {
  const entries = [];
  const years = new Set();
  for (const note of notes) {
    const photos = photoCount(note);
    if (!photos) continue;
    const year = note.date.slice(0, 4);
    years.add(year);
    entries.push({ note, photos, year, source: note.voices ? "sample" : "personal" });
  }
  let last;
  function search({ query = "", year = "", source = "all" } = {}) {
    const term = normalizeAlbumQuery(query);
    if (last?.term === term && last.year === year && last.source === source) return last.result;
    const matches = [];
    let photos = 0;
    for (const entry of entries) {
      if (year && entry.year !== year || source !== "all" && source !== entry.source) continue;
      if (!matchesMemory(entry, term, translateSample)) continue;
      matches.push(entry.note);
      photos += entry.photos;
    }
    const result = { matches, photos };
    last = { term, year, source, result };
    return result;
  }
  return { years: [...years].sort().reverse(), search };
}
