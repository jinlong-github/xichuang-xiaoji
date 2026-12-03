// Decorative chapter vignettes. Original vectors use the current theme's paper and accent.
const heart = '<path d="M0 12C-34-9-12-31 0-16 12-31 34-9 0 12Z"/>';
const drawings = {
  album: `
    <g transform="translate(20 14) rotate(-13 53 42)">
      <rect width="92" height="78" rx="8" fill="var(--sweet-alt)"/>
      <rect x="7" y="7" width="78" height="53" rx="4" fill="#e6bec2"/>
      <circle cx="58" cy="23" r="10" fill="#ffebbe" stroke="none"/>
      <path d="M8 59 30 33 45 50 62 37 84 59" fill="#a8b69e"/>
    </g>
    <g transform="translate(78 28) rotate(9 44 39)">
      <rect width="88" height="78" rx="8" fill="var(--surface)"/>
      <rect x="7" y="7" width="74" height="50" rx="4" fill="var(--tint)"/>
      <g transform="translate(44 33) scale(.7)" fill="var(--accent)" stroke="none">${heart}</g>
      <path d="M29 66h30" stroke-width="2" opacity=".5"/>
    </g>`,
  planet: `
    <circle cx="100" cy="62" r="40" fill="var(--sweet-lilac)"/>
    <ellipse cx="100" cy="62" rx="71" ry="22" transform="rotate(-23 100 62)"
      stroke-width="2" fill="none"/>
    <path d="M77 30q-25 30 0 64m46-64q25 30 0 64M63 63h74" opacity=".3" fill="none"/>
    <g transform="translate(100 67) scale(.86)" fill="var(--accent)" stroke="none">${heart}</g>
    <g fill="#ffdf9d"><path d="m28 24 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>
      <path d="m165 84 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/></g>
    <circle cx="159" cy="25" r="3" fill="var(--accent)"/>`,
  day: `
    <g transform="translate(42 19) rotate(-7 59 45)">
      <rect width="112" height="88" rx="11" fill="var(--surface)"/>
      <path d="M0 27V11Q0 0 11 0H101Q112 0 112 11V27Z" fill="var(--tint)"/>
      <path d="M25-6v19m62-19v19" stroke-width="5" stroke-linecap="round"/>
      <g fill="var(--sweet)"><rect x="15" y="39" width="16" height="13" rx="3"/>
        <rect x="40" y="39" width="16" height="13" rx="3"/>
        <rect x="65" y="39" width="16" height="13" rx="3"/>
        <rect x="15" y="61" width="16" height="13" rx="3"/>
        <rect x="40" y="61" width="16" height="13" rx="3"/></g>
      <g transform="translate(87 72) scale(.55)" fill="var(--accent)" stroke="none">${heart}</g>
    </g>`,
  game: `
    <g transform="translate(28 30) rotate(-10 38 39)">
      <rect width="76" height="76" rx="13" fill="#e6cba6"/>
      <path d="M14 14h48m-48 16h48m-48 16h48m-48 16h48
        M14 14v48m16-48v48m16-48v48m16-48v48" stroke="#a98a65"/>
      <circle cx="30" cy="30" r="7.4" fill="#49414b" stroke="none"/>
      <circle cx="46" cy="46" r="7.4" fill="#fff6e5" stroke="#b8a28c"/>
      <circle cx="46" cy="30" r="7.4" fill="#49414b" stroke="none"/>
    </g>
    <g transform="translate(103 15) rotate(12 36 36)">
      <rect width="70" height="70" rx="15" fill="var(--surface)"/>
      <g transform="translate(35 39) scale(.82)" fill="var(--accent)" stroke="none">${heart}</g>
    </g>`,
  room: `
    <path d="M48 52 100 13 152 52V105H48Z" fill="var(--sweet-alt)"/>
    <path d="M36 53 100 7 164 53" fill="none" stroke="var(--accent)"
      stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="61" y="57" width="30" height="28" rx="5" fill="#e4dbb8"/>
    <path d="M76 57v28M61 71h30" stroke="#b19b82"/>
    <path d="M109 105V75a15 15 0 0 1 30 0v30Z" fill="var(--tint)"/>
    <circle cx="131" cy="87" r="2" fill="var(--accent)"/>
    <g transform="translate(100 39) scale(.44)" fill="var(--accent)" stroke="none">${heart}</g>`,
  desk: `
    <path d="M100 31Q63 9 21 24v72q43-10 79 11 35-21 79-11V24Q137 9 100 31Z"
      fill="var(--surface)"/>
    <path d="M100 31v76" stroke-width="2"/>
    <g stroke="var(--accent)" opacity=".35" stroke-linecap="round">
      <path d="M36 43q26-5 49 7M36 57q26-5 49 7M36 71q26-5 49 7
        M116 65q22-11 47-6M116 79q22-11 47-6" fill="none"/>
    </g>
    <g transform="translate(140 42) scale(.5)" fill="var(--accent)" stroke="none">${heart}</g>`,
  account: `
    <g transform="translate(40 20)">
      <rect width="120" height="86" rx="13" fill="var(--surface)"/>
      <rect x="8" y="8" width="104" height="70" rx="9" fill="var(--sweet-lilac)"/>
      <circle cx="39" cy="36" r="17" fill="var(--tint)"/>
      <circle cx="81" cy="36" r="17" fill="var(--sweet-alt)"/>
      <g transform="translate(60 67) scale(.45)" fill="var(--accent)" stroke="none">${heart}</g>
    </g>`
};

export function pageArt(kind) {
  if (!Object.hasOwn(drawings, kind)) return "";
  return `<svg class="page-art" viewBox="0 0 200 124" aria-hidden="true" focusable="false"
    xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="100" cy="103" rx="80" ry="10" fill="var(--tint)" opacity=".65"/>
    <g fill="none" stroke="var(--accent)" stroke-width="1.3" stroke-linejoin="round">
      ${drawings[kind]}
    </g>
    <g fill="var(--accent)" opacity=".6"><path d="m18 12 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
      <path d="m184 72 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/>
      <circle cx="26" cy="96" r="2"/><circle cx="172" cy="13" r="2"/></g>
  </svg>`;
}

export function mountPageArt() {
  for (const heading of document.querySelectorAll("[data-page-art]")) {
    if (!heading.querySelector(".page-art")) {
      heading.insertAdjacentHTML("beforeend", pageArt(heading.dataset.pageArt));
    }
  }
}
