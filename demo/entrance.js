import { makeEntranceScene } from "./entrance-scene.js";

const seenKey = "xichuang-entrance-v1";
const copy = {
  hearts: ["心动，正在靠近。", "爱心划过的地方，就是我们的故事。"],
  together: ["牵起手，一起走。", "把每一步，都走成我们的故事。"]
};

export function shouldPlayEntrance(hash, motion, seen) {
  return ["", "#home"].includes(hash) && motion === "on" && !seen;
}

function hasSeenEntrance() {
  try { return sessionStorage.getItem(seenKey) === "1"; }
  catch { return true; }
}

function rememberEntrance() {
  try { sessionStorage.setItem(seenKey, "1"); return true; }
  catch { return false; }
}

function announceState() {
  window.dispatchEvent(new Event("journal:entrance"));
}

function setPhase(state, phase) {
  state.dialog.dataset.phase = phase;
  const words = copy[phase] || copy.together;
  state.dialog.querySelector("h2").textContent = words[0];
  state.dialog.querySelector(".entrance-caption").textContent = words[1];
}

function stopTimers(state) {
  state.timers.forEach(timer => clearTimeout(timer));
  state.timers = [];
}

function finishEntrance(state, restoreFocus = true) {
  if (!state.active) return;
  state.active = false;
  stopTimers(state);
  document.documentElement.removeAttribute("data-intro-active");
  if (state.dialog.open) state.dialog.close();
  if (restoreFocus && state.returnFocus?.isConnected && !document.hidden) {
    if (!state.returnFocus.closest("[hidden]")) {
      state.returnFocus.focus({ preventScroll: true });
    }
  }
  announceState();
}

function later(state, delay, callback) {
  state.timers.push(setTimeout(() => {
    if (state.active) callback();
  }, delay));
}

function playEntrance(state, automatic) {
  if (state.disposed || state.active || document.hidden) return false;
  if (document.querySelector("dialog[open]")) return false;
  const still = document.documentElement.dataset.motion !== "on";
  if (automatic && still) return false;
  state.returnFocus = automatic ? document.querySelector("#main") : document.activeElement;
  state.dialog.dataset.still = String(still);
  setPhase(state, still ? "together" : "hearts");
  try { state.dialog.showModal(); } catch { return false; }
  state.active = true;
  document.documentElement.dataset.introActive = "true";
  if (!rememberEntrance() && automatic) {
    finishEntrance(state);
    return false;
  }
  state.dialog.querySelector(".entrance-skip").focus({ preventScroll: true });
  announceState();
  if (!still) {
    later(state, 1600, () => setPhase(state, "together"));
    later(state, 4800, () => setPhase(state, "reveal"));
    later(state, 5800, () => finishEntrance(state));
  }
  return true;
}

export function createEntranceController(dialog) {
  const state = { dialog, active: false, disposed: false, timers: [], returnFocus: null };
  const events = new AbortController();
  const options = { signal: events.signal };
  const finish = (restoreFocus = true) => finishEntrance(state, restoreFocus);
  dialog.querySelectorAll("button").forEach(button => {
    button.addEventListener("click", () => finish(), options);
  });
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    finish();
  }, options);
  dialog.addEventListener("close", () => {
    if (!dialog.open) finish(false);
  }, options);
  window.addEventListener("hashchange", () => finish(false), options);
  window.addEventListener("pagehide", () => finish(false), options);
  window.addEventListener("journal:motion", () => {
    if (document.documentElement.dataset.motion !== "on") finish();
  }, options);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) finish(false);
  }, options);
  return {
    play: (automatic = false) => playEntrance(state, automatic),
    finish,
    dispose() { state.disposed = true; events.abort(); finish(false); dialog.remove(); }
  };
}

function entranceDialog() {
  const dialog = document.createElement("dialog");
  dialog.id = "love-entrance";
  dialog.className = "love-entrance";
  dialog.setAttribute("aria-labelledby", "entrance-title");
  dialog.setAttribute("aria-describedby", "entrance-caption");
  dialog.innerHTML = `
    <button class="entrance-skip" type="button">跳过开场</button>
    <div class="entrance-copy">
      <span class="entrance-eyebrow" translate="no">LONGLONG &amp; JINGJING</span>
      <h2 id="entrance-title">心动，正在靠近。</h2>
      <p id="entrance-caption" class="entrance-caption">爱心划过的地方，就是我们的故事。</p>
    </div>
    <button class="entrance-enter" type="button">进入我们的故事</button>
    <span class="entrance-progress" aria-hidden="true"><i></i></span>`;
  dialog.prepend(makeEntranceScene());
  return dialog;
}

export function mountEntrance() {
  const replay = document.querySelector("#entrance-replay");
  if (!replay || document.querySelector("#love-entrance")) return;
  const dialog = entranceDialog();
  if (typeof dialog.showModal !== "function") return;
  document.body.append(dialog);
  const controller = createEntranceController(dialog);
  replay.hidden = false;
  const replayOpening = () => controller.play();
  replay.addEventListener("click", replayOpening);
  const frame = requestAnimationFrame(() => {
    if (shouldPlayEntrance(location.hash, document.documentElement.dataset.motion,
      hasSeenEntrance())) controller.play(true);
  });
  return {
    ...controller,
    dispose() {
      cancelAnimationFrame(frame);
      replay.removeEventListener("click", replayOpening);
      replay.hidden = true;
      controller.dispose();
    }
  };
}
