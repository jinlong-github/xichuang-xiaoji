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

export function albumYears(notes) {
  return [...new Set(notes.filter(note => photoCount(note)).map(note => note.date.slice(0, 4)))]
    .sort().reverse();
}

function normalize(value) {
  return String(value ?? "").normalize("NFKC").trim().toLocaleLowerCase();
}

export function filterAlbum(notes, { query = "", year = "", source = "all" } = {}) {
  const term = normalize(query);
  return notes.filter(note => {
    if (!photoCount(note) || (year && !note.date.startsWith(year + "-"))) return false;
    if (source === "personal" && note.voices || source === "sample" && !note.voices) return false;
    const values = [note.title, note.date, note.place, ...(note.tags || []), note.body];
    return !term || values.some(value => normalize(value).includes(term));
  });
}
