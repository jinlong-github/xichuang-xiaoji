import { participants } from "./participants.js";
import { renderDay, renderGame } from "./activities.js";
import { mountJournal } from "./journal.js";
import { findNotes } from "./markdown.js";
import { openNote, renderAlbum, renderTimeline } from "./paper-ui.js";
import { mountRoom } from "./room.js";
import { notes } from "./sample-data.js";

const pages = [...document.querySelectorAll("[data-page]")];
const links = [...document.querySelectorAll("nav [data-view]")];
const aliases = {timeline: "home", journal: "desk", birthday: "day", games: "game"};
const search = document.querySelector("#search");
const game = document.querySelector("#game");
const deskPage = document.querySelector('[data-page="desk"]');
let refreshDesk;
const gameContext = {
  notes,
  photoURL: path => path,
  openNote: id => openNote(notes.find(note => note.id === id))
};

function showView(moveFocus = false) {
  const hash = location.hash.slice(1);
  if (hash === "main") return;
  const name = Object.hasOwn(aliases, hash) ? aliases[hash] : hash;
  const active = pages.find(page => page.dataset.page === name) || pages[0];
  if (active === deskPage && (deskPage.hidden || !refreshDesk)) {
    if (refreshDesk) refreshDesk();
    else refreshDesk = mountJournal(deskPage.querySelector("#journal"));
  }
  pages.forEach(page => { page.hidden = page !== active; });
  links.forEach(link => {
    if (link.dataset.view === active.dataset.page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (active.dataset.page === "game") renderGame(game, gameContext);
  if (active.dataset.page === "day") renderDay(document.querySelector("#countdown"));
  if (moveFocus) {
    const main = document.querySelector("#main");
    main.focus({preventScroll: true});
    window.scrollTo(0, 0);
  }
}

function updateTimeline() {
  renderTimeline(findNotes(notes, search.value), search.value.trim());
}

const coverOwners = participants.map((name, index) => {
  const author = document.createElement("span");
  author.className = index === 0 ? "owner-first" : "owner-second";
  author.textContent = name;
  return author;
});
document.querySelector("#cover-owners").replaceChildren(coverOwners[0], " 和 ", coverOwners[1]);
mountRoom(document.querySelector("#room-demo"));
const featured = document.querySelector('[data-action="featured"]');
featured.addEventListener("click", () => openNote(notes[0]));
search.addEventListener("input", updateTimeline);
window.addEventListener("hashchange", () => showView(true));
window.addEventListener("focus", () => {
  if (!deskPage.hidden) refreshDesk?.();
});
renderAlbum(findNotes(notes));
updateTimeline();
showView();
