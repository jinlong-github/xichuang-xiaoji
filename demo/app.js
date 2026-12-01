import { participants, encounterAt } from "./participants.js";
import { renderDay, renderGame } from "./activities.js";
import { mountJournal } from "./journal.js";
import { findNotes } from "./markdown.js";
import { openNote, renderAlbum } from "./paper-ui.js";
import { mountRoom } from "./room.js";
import { notes } from "./sample-data.js";
import { mountCollection } from "./collection.js";
import { mountMotion } from "./motion.js";
import { memoryDate } from "./album-date.js";

const pages = [...document.querySelectorAll("[data-page]")];
const links = [...document.querySelectorAll(".primary-nav [data-view]")];
const aliases = { timeline: "home", journal: "desk", birthday: "day", games: "game" };
const deskPage = document.querySelector('[data-page="desk"]');
const game = document.querySelector("#game");
let refreshDesk;
let pendingWrite = false;
let pendingStage;
const gameContext = {
  notes, photoURL: path => path,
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
    document.querySelector("#main").focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  if (active === deskPage && pendingWrite) {
    pendingWrite = false;
    deskPage.querySelector("[data-do=write]").click();
    const form = deskPage.querySelector(".desk-form");
    if (pendingStage && !["title", "mine", "yours"].some(key => form.elements[key].value)) {
      form.elements.stage.value = pendingStage;
      form.dispatchEvent(new Event("input", { bubbles: true }));
    }
    pendingStage = undefined;
    form.scrollIntoView({ block: "start" });
  }
}

function writeMemory(stage) {
  pendingWrite = true;
  pendingStage = stage;
  if (location.hash === "#desk") showView();
  else location.hash = "desk";
}

const owners = participants.map(name => {
  const owner = document.createElement("span");
  owner.textContent = name;
  return owner;
});
const heart = document.createElement("span");
heart.textContent = "♡";
heart.setAttribute("aria-hidden", "true");
document.querySelector("#cover-owners").replaceChildren(owners[0], heart, owners[1]);
const encounter = document.querySelector("#encounter-start");
encounter.dateTime = encounterAt;
encounter.textContent = encounterAt.slice(0, 16).replace("T", " ").replaceAll("-", "/");
const featured = notes.find(note => note.id === "together");
document.querySelector("#featured-date").textContent = memoryDate(featured, ".") + " · 模拟故事";
const refreshCollection = mountCollection(writeMemory);
mountMotion();
mountRoom(document.querySelector("#room-demo"));
document.querySelector('[data-action="featured"]').addEventListener("click", () => {
  openNote(featured);
});
document.querySelector("[data-explore]").addEventListener("click", () => {
  document.querySelector("#journey").scrollIntoView({ block: "start" });
});
document.querySelectorAll("[data-write]").forEach(button => {
  button.addEventListener("click", () => writeMemory());
});
window.addEventListener("hashchange", () => showView(true));
window.addEventListener("focus", () => {
  if (!deskPage.hidden) refreshDesk?.();
  refreshCollection();
});
window.addEventListener("journal:changed", () => refreshCollection(true));
renderAlbum(findNotes(notes));
showView();
