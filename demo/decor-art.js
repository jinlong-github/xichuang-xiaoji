// Original vector artwork. Every piece occupies a different location in the room.
export const decorArt = Object.freeze({
  flowers: { box: "300 350 42 60", art: `
    <g stroke="#668e75" stroke-width="2" fill="none">
      <path d="M321 395l-12-23m12 23 11-26m-11 26v-36"/>
      <path d="M321 384q-12-9-17 0 9 7 17 0" fill="#9bb496"/>
    </g>
    <path d="M310 387h23l-4 17h-15Z" fill="#d9a7b9" stroke="#966a80"/>
    <g fill="#e993ad" stroke="#bb698b" stroke-width=".8">
      <circle cx="309" cy="371" r="7"/><circle cx="332" cy="369" r="7"/>
      <circle cx="321" cy="359" r="8"/>
    </g>
    <g fill="#ffe6b8"><circle cx="309" cy="371" r="2.4"/>
      <circle cx="332" cy="369" r="2.4"/><circle cx="321" cy="359" r="3"/></g>` },
  frame: { box: "46 190 78 58", art: `
    <rect x="49" y="193" width="72" height="51" rx="4" fill="#9f7484"/>
    <rect x="54" y="198" width="62" height="41" rx="2" fill="#ffe8cf"/>
    <circle cx="99" cy="210" r="7" fill="#edaaac"/>
    <path d="M55 237l19-22 16 17 11-12 14 17Z" fill="#9aa992"/>
    <path d="M84 213c-14-8-7-16 0-8 7-8 14 0 0 8" fill="#c26d89"/>` },
  cushion: { box: "410 284 85 80", art: `
    <g transform="translate(452 328) rotate(9)">
      <path d="M0 26C-54-3-19-40 0-15 19-40 54-3 0 26Z"
        fill="#e58da9" stroke="#ad617c" stroke-width="1.8"/>
      <path d="M0 20C-42-4-15-30 0-9 15-30 42-4 0 20Z"
        fill="none" stroke="#ffe4db" stroke-width="1.3" stroke-dasharray="3 3"/>
    </g>` },
  garland: { box: "150 18 340 76", art: `
    <path d="M155 26Q320 94 485 26" fill="none" stroke="#937477" stroke-width="2"/>
    <g fill="#fff1ad" stroke="#c28b58" stroke-width="1">
      <path d="M184 39l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/>
      <path d="M252 56l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/>
      <path d="M320 60l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/>
      <path d="M388 56l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/>
      <path d="M456 39l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/>
    </g>` },
  musicbox: { box: "495 274 57 50", art: `
    <path d="M500 292l7-14h34l7 14Z" fill="#dba4b2" stroke="#9e6e83"/>
    <rect x="498" y="292" width="52" height="22" rx="5" fill="#ba849b" stroke="#96677e"/>
    <rect x="502" y="296" width="44" height="5" rx="2" fill="#f4cfae"/>
    <path d="M522 290v-10l10-2v10" stroke="#8e5c79" stroke-width="2" fill="none"/>
    <ellipse cx="519" cy="291" rx="4" ry="2.5" fill="#8e5c79"/>
    <ellipse cx="529" cy="288" rx="4" ry="2.5" fill="#8e5c79"/>
    <path d="M495 314h58v7h-58Z" fill="#b5847c"/>` },
  moon: { box: "569 126 51 91", art: `
    <path d="M594 126v17m-15 31v25m30-25v14" fill="none" stroke="#987482"/>
    <path d="M601 145a17 17 0 1 0 10 27 16 16 0 0 1-10-27Z"
      fill="#ffdf9c" stroke="#b9926a" stroke-width="1.4"/>
    <path d="M579 198l3 5 6 1-4 4 1 6-6-3-5 3 1-6-4-4 6-1Z" fill="#e9adc3"/>
    <circle cx="609" cy="190" r="4" fill="#f4ca8f"/>` }
});

export function decorLayers(placements = {}) {
  return Object.entries(decorArt).map(([id, item]) => {
    const transform = placements[id] ? ' transform="' + placements[id] + '"' : "";
    return '<g data-world-decor="' + id + '" hidden=""' + transform + '>' + item.art + "</g>";
  }).join("");
}

export function decorThumbnail(id) {
  const item = decorArt[id];
  return item ? '<svg viewBox="' + item.box + '" aria-hidden="true" focusable="false">' +
    item.art + "</svg>" : "";
}
