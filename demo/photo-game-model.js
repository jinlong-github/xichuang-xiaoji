export function gamePhotos(notes, photoURL) {
  const cards = [];
  for (const note of notes) {
    if (!note.place || !note.place.trim() || note.photoShowsPlace === false) continue;
    for (const photo of note.photos) {
      const src = photoURL(photo.path);
      if (src) cards.push({src, place: note.place, noteId: note.id});
    }
  }
  return cards;
}

export function nextPhoto(length, current = -1, random = Math.random) {
  if (length === 0) return -1;
  if (length === 1) return 0;
  if (current < 0 || current >= length) return Math.floor(random() * length);
  const index = Math.floor(random() * (length - 1));
  return index >= current ? index + 1 : index;
}
