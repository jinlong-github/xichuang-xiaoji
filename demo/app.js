import { mountAppearance } from "./appearance.js";
import { mountPageArt } from "./page-art.js";
import { mountPreviewBanner } from "./preview-ui.js";
import { mountWorkspaces } from "./workspace.js";
import { mountSidebar } from "./sidebar.js";
import { mountDashboard, renderDashboardMemories } from "./dashboard.js";
import { participants, encounterAt } from "./participants.js";
import { mountDateBoard } from "./date-board.js";
import { findNotes } from "./markdown.js";
import { openNote, renderAlbum, closeReader } from "./paper-ui.js";
import { mountRoom, disposeRoom } from "./room.js";
import { notes } from "./sample-data.js";
import { mountCollection } from "./collection.js";
import { mountMotion } from "./motion.js";
import { mountLoveClock } from "./love-clock.js";
import { mountLoveWorld } from "./love-world.js";
import { mountDecorStudio } from "./decor-studio.js";
import { mountTogether } from "./together.js";
import { mountLifeHome } from "./life.js";
import { lazyModule, featureStyle, activateFeature } from "./feature-loader.js";
import { mountPlanet } from "./planet.js";
import { memoryDate } from "./album-date.js";
import { initAccess, refreshAccess, accessState, can, canReadPrivate } from "./access.js";
import { onAccessChange } from "./access.js";
import { renderAccount } from "./account.js";
import { loadCloudNotes } from "./cloud-notes.js";
import { createMemoryViews } from "./memory-list.js";

const pages = [...document.querySelectorAll("[data-page]")];
const links = [...document.querySelectorAll(".masthead [data-view]")];
const aliases = { timeline: "memory-timeline", journal: "desk", birthday: "day", games: "game" };
const deskPage = document.querySelector('[data-page="desk"]');
const game = document.querySelector("#local-games");
const homePage = document.querySelector('[data-page="home"]');
const entranceFeature = lazyModule(async () => {
  const [entrance] = await Promise.all([import("./entrance.js"), featureStyle("entrance")]);
  return entrance;
});
const journalFeature = lazyModule(() => import("./journal.js"));
const companionFeature = lazyModule(() => import("./companion.js"));
const lifeFeature = lazyModule(() => import("./life-panel.js"));
const gameFeature = lazyModule(async () => {
  const [games] = await Promise.all([import("./games.js"), featureStyle("game")]);
  return games;
});
const onlineFeature = lazyModule(async () => {
  const [online] = await Promise.all([
    import("./online-games.js"), featureStyle("game"), featureStyle("junqi")
  ]);
  return online;
});
let refreshDesk;
let offerPlan;
let pendingPlan;
let refreshCollection;
let pendingPersonal = false;
let refreshDecor;
let refreshWorkspaces;
let renderPlanet;
let dateMemories;
const memoryViews = createMemoryViews({
  home: renderDashboardMemories, album: renderAlbum, day: entries => dateMemories?.entries(entries),
  planet: entries => {
    renderPlanet ||= mountPlanet(document.querySelector("#planet-view"), openNote);
    renderPlanet(entries);
  }
});
let contentVersion = 0;
let contentDirty = true;
const deferredCatalogue = new Set(["account", "game"]);
let pendingWrite = false;
let pendingStage;
let pendingPrompt;
let contentIdentity;
let contentSlot;
let privateAccess = false;
const gameContext = {
  featureStyle,
  notes, photoURL: path => path,
  openNote: id => openNote(notes.find(note => note.id === id))
};

function pendingEditor() {
  if (!pendingWrite || !can("notesCreate")) return;
  pendingWrite = false;
  if (pendingPrompt) {
    const title = pendingPrompt;
    pendingPrompt = undefined;
    pendingStage = undefined;
    refreshDesk?.openPrompt(title);
    return;
  }
  deskPage.querySelector("[data-do=write]")?.click();
  const form = deskPage.querySelector(".desk-form");
  if (!form) return;
  if (pendingStage && !["title", "mine", "yours"].some(key => form.elements[key].value)) {
    form.elements.stage.value = pendingStage;
    form.dispatchEvent(new Event("input", { bubbles: true }));
  }
  pendingStage = undefined;
  form.scrollIntoView({ block: "start" });
}

function requestedView() {
  const hash = location.hash.slice(1).split("?")[0];
  const name = Object.hasOwn(aliases, hash) ? aliases[hash] : hash;
  if (["desk", "room"].includes(name) && !canReadPrivate()) return "account";
  return name;
}

function revealNav() {
  const link = document.querySelector('.primary-nav [aria-current="page"]');
  if (!link) return;
  const nav = link.parentElement;
  const item = link.getBoundingClientRect();
  const bounds = nav.getBoundingClientRect();
  if (item.left < bounds.left) nav.scrollLeft += item.left - bounds.left;
  if (item.right > bounds.right) nav.scrollLeft += item.right - bounds.right;
}

function showView(moveFocus = false) {
  const name = requestedView();
  delete document.documentElement.dataset.deferHomePortrait;
  if (name === "main") {
    if (contentDirty) refreshContent();
    return;
  }
  const anchor = ["memory-timeline", "together-today"].includes(name) ? name : null;
  const active = pages.find(page => page.dataset.page === name) || pages[0];
  const enteringDesk = active === deskPage && deskPage.hidden;
  const enteringHome = active === homePage && homePage.hidden;
  pages.forEach(page => { if (page.hidden !== (page !== active)) page.hidden = page !== active; });
  if (active === deskPage) showDesk(enteringDesk);
  if (active.dataset.page === "home") {
    activateFeature(active, entranceFeature, module => module.mountEntrance());
  }
  mountPageArt(active);
  memoryViews.show(active.dataset.page);
  if (active === homePage && accessState().ready) {
    if (!refreshCollection) {
      refreshCollection = mountCollection(writeMemory, () => !homePage.hidden, pendingPersonal);
    } else if (enteringHome || pendingPersonal) refreshCollection(pendingPersonal);
    pendingPersonal = false;
  }
  refreshWorkspaces?.();
  syncNavigation(anchor || active.dataset.page);
  if (active.dataset.page === "account") renderAccount(document.querySelector("#account-panel"));
  if (anchor) {
    const section = document.getElementById(anchor);
    section.tabIndex = -1;
    section.focus({ preventScroll: true });
    section.scrollIntoView();
  } else if (moveFocus) {
    document.querySelector("#main").focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  workspaceChanged();
  const view = active.dataset.page;
  if (deferredCatalogue.has(view)) contentDirty = true;
  else if (contentDirty || (moveFocus && view === "planet")) refreshContent();
}

function syncNavigation(name) {
  const panel = document.querySelector(
    '[data-workspace="room"] [data-workspace-panel]:not([hidden])');
  const tab = panel?.dataset.workspacePanel;
  const roomLinks = { decor: "room", mail: "room-mail", companions: "room-companions",
    life: "room-life" };
  const key = name === "room" ? roomLinks[tab] || "room" : name;
  links.forEach(link => {
    if (link.dataset.view === key) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  revealNav();
}

function showDesk(entering) {
  const root = deskPage.querySelector("#journal");
  if (refreshDesk) {
    if (entering) refreshDesk();
    pendingEditor();
    return;
  }
  activateFeature(root, journalFeature, module => {
    if (!canReadPrivate()) return;
    refreshDesk ||= module.mountJournal(root);
    pendingEditor();
  });
}

function mountVisibleWorkspaces() {
  const show = (id, load, mount) => {
    const root = document.querySelector(id);
    activateFeature(root, load, module => mount(module, root));
  };
  show("#companions", companionFeature, (module, root) => module.mountCompanion(root));
  show("#life-space", lifeFeature, (module, root) => {
    offerPlan ||= module.mountLife(root, prompt => writeMemory("daily", prompt));
    if (pendingPlan) {
      const prompt = pendingPlan;
      pendingPlan = undefined;
      offerPlan(prompt);
    }
  });
  const room = document.querySelector("#room-demo");
  if (!room.closest("[hidden]")) mountRoom(room, openPlan);
  show("#local-games", gameFeature, module => module.mountGames(game, gameContext));
  show("#online-games", onlineFeature, (module, root) => module.mountOnlineGames(root));
}

function workspaceChanged() {
  if (requestedView() === "room") syncNavigation("room");
  mountVisibleWorkspaces();
  refreshDecor?.();
  window.dispatchEvent(new Event("journal:view"));
}

function openPlan(prompt) {
  if (!can("notesCreate")) return;
  pendingPlan = prompt;
  const destination = "#room?tab=life";
  if (location.hash === destination) showView();
  else location.hash = destination;
}

function writeMemory(stage, prompt) {
  if (!can("notesCreate")) {
    pendingWrite = false;
    pendingPrompt = undefined;
    pendingStage = undefined;
    location.hash = "account";
    showView(true);
    return;
  }
  pendingWrite = true;
  pendingStage = stage;
  pendingPrompt = prompt;
  if (location.hash === "#desk") showView();
  else location.hash = "desk";
}

function renderCover() {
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
  document.querySelector('[data-action="featured"]').addEventListener("click", () => {
    openNote(featured);
  });
}

function renderMemories(entries) {
  memoryViews.set(findNotes(entries));
  memoryViews.show(pages.find(page => !page.hidden)?.dataset.page);
}

function clearUnavailableMemories() {
  dateMemories?.status("unavailable");
  memoryViews.clear(findNotes(notes));
}

async function refreshContent() {
  const view = pages.find(page => !page.hidden)?.dataset.page;
  if (!accessState().ready || deferredCatalogue.has(view)) {
    contentDirty = true;
    return;
  }
  contentDirty = false;
  const version = ++contentVersion;
  if (accessState().error) return clearUnavailableMemories();
  try {
    const cloud = await loadCloudNotes();
    if (version !== contentVersion) return;
    renderMemories([...notes, ...cloud]);
    dateMemories?.status("ready");
  } catch {
    if (version === contentVersion) clearUnavailableMemories();
  }
}

function retryDateMemories() {
  dateMemories?.status("loading");
  return refreshContent();
}

function updateAccess() {
  const changed = contentIdentity !== accessState().user?.id ||
    contentSlot !== accessState().user?.slot || privateAccess !== canReadPrivate();
  contentIdentity = accessState().user?.id;
  contentSlot = accessState().user?.slot;
  privateAccess = canReadPrivate();
  if (!can("notesCreate")) {
    pendingWrite = false;
    pendingStage = undefined;
    pendingPrompt = undefined;
  }
  if (changed) {
    pendingPersonal = false;
    pendingPlan = undefined;
    pendingPrompt = undefined;
    pendingWrite = false;
    pendingStage = undefined;
    closeReader();
    refreshDesk?.dispose();
    refreshDesk = undefined;
    deskPage.querySelector("#journal").replaceChildren();
    disposeRoom(document.querySelector("#room-demo"));
    contentVersion++;
    contentDirty = true;
    dateMemories?.status("loading");
    memoryViews.clear(findNotes(notes));
    showView();
    return;
  }
  refreshDesk?.syncPermissions();
  refreshWorkspaces?.();
  if (requestedView() === "room") mountVisibleWorkspaces();
}

function bindNavigation() {
  document.querySelector("[data-explore]").addEventListener("click", () => {
    document.querySelector("#journey").scrollIntoView({ block: "start" });
  });
  document.querySelectorAll("[data-write]:not([data-ritual-write])").forEach(button => {
    button.addEventListener("click", () => writeMemory());
  });
  window.addEventListener("hashchange", () => showView(true));
  window.addEventListener("journal:language", revealNav);
  window.addEventListener("focus", async () => {
    await refreshAccess();
    if (!deskPage.hidden && canReadPrivate()) refreshDesk?.();
    if (requestedView() === "room") mountVisibleWorkspaces();
    refreshContent();
    if (!homePage.hidden) refreshCollection?.();
  });
  window.addEventListener("journal:changed", () => {
    if (!homePage.hidden && refreshCollection) refreshCollection(true);
    else pendingPersonal = true;
    refreshContent();
  });
}

async function start() {
  mountSidebar();
  mountAppearance();
  mountDashboard();
  mountPreviewBanner();
  refreshWorkspaces = mountWorkspaces(workspaceChanged);
  renderCover();
  mountMotion();
  bindNavigation();
  mountLoveClock(document.querySelector(".love-clock"), encounterAt);
  const homeWorld = document.querySelector("#home-dashboard .love-world");
  mountLoveWorld(homeWorld);
  refreshDecor = mountDecorStudio(document.querySelector("#decor-studio"), homeWorld);
  mountTogether(document.querySelector("#together-today"), title => writeMemory("daily", title));
  mountLifeHome(document.querySelector("#life-home"));
  dateMemories = mountDateBoard(document.querySelector("#countdown"),
    document.querySelector("[data-date-home-link]"), { plan: openPlan, open: openNote,
      canWrite: () => can("notesCreate"), retry: retryDateMemories,
      write: date => writeMemory("daily", { date }) });
  memoryViews.set(findNotes(notes));
  showView();
  await initAccess();
  contentIdentity = accessState().user?.id;
  contentSlot = accessState().user?.slot;
  privateAccess = canReadPrivate();
  onAccessChange(updateAccess);
  showView();
}

start().catch(() => {
  document.documentElement.dataset.auth = "guest";
  document.querySelector("#source-help").textContent = "内容暂时无法载入，请刷新后重试。";
});
