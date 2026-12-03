// Calendar calculations use Beijing civil dates so devices abroad show the same count.
"use strict";

{
  const dayMs = 24 * 60 * 60 * 1000;
  const beijingDate = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "numeric", day: "numeric"
  });

  function validDay(month, day) {
    if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
    if (month < 1 || month > 12 || day < 1) return false;
    return day <= new Date(Date.UTC(2000, month, 0)).getUTCDate();
  }

  function civilToday(instant) {
    const parts = beijingDate.formatToParts(instant);
    const date = Object.fromEntries(parts.map(({type, value}) => [type, Number(value)]));
    return {year: date.year, month: date.month, day: date.day};
  }

  function occurrence(year, month, day) {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return Date.UTC(year, month - 1, Math.min(day, lastDay));
  }

  function countdown(month, day, instant = new Date()) {
    if (!validDay(month, day)) throw new RangeError("请填写有效的月和日");
    const today = civilToday(instant);
    const start = Date.UTC(today.year, today.month - 1, today.day);
    let target = occurrence(today.year, month, day);
    if (target < start) target = occurrence(today.year + 1, month, day);
    return {
      days: (target - start) / dayMs,
      date: new Date(target).toISOString().slice(0, 10)
    };
  }

  function gamePhotos(notes, photoURL) {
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

  function nextPhoto(length, current = -1, random = Math.random) {
    if (length === 0) return -1;
    if (length === 1) return 0;
    if (current < 0 || current >= length) return Math.floor(random() * length);
    const index = Math.floor(random() * (length - 1));
    return index >= current ? index + 1 : index;
  }

  globalThis.Occasions = {validDay, countdown, gamePhotos, nextPhoto};
}

if (typeof module !== "undefined" && module.exports) module.exports = globalThis.Occasions;
