const icons = {
  home: '<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3Z"/>',
  "memory-timeline": '<path d="M12 3v18M7 7h5m0 10h5"/><circle cx="5" cy="7" r="2"/>' +
    '<circle cx="19" cy="17" r="2"/>',
  album: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="2"/>' +
    '<path d="m4 18 5-5 4 4 3-4 5 5"/>',
  planet: '<circle cx="12" cy="12" r="7"/><ellipse cx="12" cy="12" rx="11" ry="4" ' +
    'transform="rotate(-35 12 12)"/>',
  day: '<rect x="3" y="6" width="18" height="15" rx="3"/><path d="M7 3v6m10-6v6M3 11h18"/>',
  game: '<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M6 10v5m-2-2h5m7-2h1m2 3h1"/>',
  room: '<path d="m3 10 9-7 9 7v10H3Z"/><path d="M12 17c-9-5-3-10 0-6 3-4 9 1 0 6Z"/>',
  "room-mail": '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
  "room-companions": '<path d="M12 20C-6 9 7 1 12 8c5-7 18 1 0 12Z"/>',
  "room-life": '<rect x="3" y="6" width="18" height="15" rx="3"/>' +
    '<path d="M7 3v6m10-6v6M3 11h18M12 14v4m-2-2h4"/>',
  "together-today": '<path d="M4 4h16v12h-9l-5 4v-4H4Z"/><path d="M8 9h8m-8 3h5"/>',
  desk: '<path d="M3 4q5-2 9 2 4-4 9-2v15q-5-2-9 2-4-4-9-2ZM12 6v15"/>'
};

function sizeChapterStrip(nav) {
  const masthead = nav.closest(".masthead");
  const root = document.documentElement;
  const measure = () => {
    const header = masthead.getBoundingClientRect(), strip = nav.getBoundingClientRect();
    root.style.setProperty("--chapter-strip-offset", Math.max(0, strip.top - header.top) + "px");
    root.style.setProperty("--chapter-strip-height", Math.max(0, header.bottom - strip.top) + "px");
  };
  measure();
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(measure);
    observer.observe(masthead);
    observer.observe(nav);
  }
}

export function mountSidebar() {
  const nav = document.querySelector(".primary-nav");
  if (!nav) return;
  for (const link of nav.querySelectorAll("[data-view]")) {
    const drawing = icons[link.dataset.view];
    if (!drawing || link.querySelector(".nav-icon")) continue;
    link.insertAdjacentHTML("afterbegin", '<svg class="nav-icon" viewBox="0 0 24 24" ' +
      'aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + drawing + "</svg>");
  }
  sizeChapterStrip(nav);
}
