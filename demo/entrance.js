import { makeEntranceScene } from "./entrance-scene.js";
import { createHeartFlow } from "./entrance-flow.js";

const copy = {
  hearts: ["万千心动，都奔向你。", "在所有可能里，我们选择了彼此。"],
  hands: ["先牵住你。", "再让整个世界，慢慢亮起。"],
  together: ["幸好，是你。", "人海很大，我的世界刚好有你。"],
  ready: ["幸好，是你。", "人海很大，我的世界刚好有你。"]
};

export function shouldPlayEntrance(hash) {
  return ["", "#home"].includes(hash);
}

function announceState() {
  window.dispatchEvent(new Event("journal:entrance"));
}

function setCopy(state, phase, immediate) {
  const words = copy[phase];
  if (!words || (!immediate && state.copyText === words[0])) return;
  const apply = () => {
    state.dialog.querySelector("h2").textContent = words[0];
    state.dialog.querySelector(".entrance-caption").textContent = words[1];
    state.copyText = words[0];
    state.dialog.removeAttribute("data-copy-changing");
  };
  if (immediate || state.still || document.hidden) apply();
  else {
    state.dialog.dataset.copyChanging = "true";
    later(state, 650, apply);
  }
}

function setPhase(state, phase, immediate = false) {
  const previous = state.dialog.dataset.phase;
  state.dialog.dataset.phase = phase;
  state.flow?.setPhase(phase);
  setCopy(state, phase, immediate || previous === "dissolve");
}

function setMotion(state) {
  state.still = document.documentElement.dataset.motion !== "on";
  state.dialog.dataset.still = String(state.still);
}

function stopTimers(state) {
  state.timers.forEach(timer => clearTimeout(timer));
  state.timers.clear();
  state.dialog.removeAttribute("data-copy-changing");
}

function syncFlow(state, paused = false) {
  if (paused) {
    if (state.flowMode !== null) state.flow?.stop();
    state.flowMode = null;
  } else if (state.flowMode !== state.still) {
    state.flow?.start(state.still);
    state.flowMode = state.still;
  }
}

function finishEntrance(state, restoreFocus = true) {
  if (!state.active) return;
  state.active = false;
  state.leaving = false;
  state.suspended = false;
  stopTimers(state);
  syncFlow(state, true);
  document.documentElement.removeAttribute("data-intro-active");
  state.dialog.removeAttribute("data-leaving");
  if (state.dialog.open) state.dialog.close();
  if (restoreFocus && state.returnFocus?.isConnected && !document.hidden) {
    if (!state.returnFocus.closest("[hidden]")) {
      state.returnFocus.focus({ preventScroll: true });
    }
  }
  announceState();
}

function later(state, delay, callback) {
  const timer = setTimeout(() => {
    state.timers.delete(timer);
    if (state.active) callback();
  }, delay);
  state.timers.add(timer);
}

function scheduleCycle(state, fromReady = false) {
  if (!state.active || state.leaving || state.still || state.suspended) return;
  if (!fromReady) {
    for (const [delay, phase] of [[4000, "hands"], [8000, "together"], [16000, "ready"]]) {
      later(state, delay, () => setPhase(state, phase));
    }
  }
  later(state, fromReady ? 8000 : 24000, () => setPhase(state, "dissolve"));
  later(state, fromReady ? 12000 : 28000, () => {
    if (state.leaving || state.still || state.suspended) return;
    stopTimers(state);
    setPhase(state, "hearts", true);
    scheduleCycle(state);
  });
}

function settleReady(state, focus = false, paused = document.hidden) {
  if (!state.active || state.leaving) return;
  stopTimers(state);
  state.suspended = paused;
  setMotion(state);
  setPhase(state, "ready", true);
  syncFlow(state, paused);
  scheduleCycle(state, true);
  if (focus && !document.hidden) {
    state.dialog.querySelector(".entrance-enter").focus({ preventScroll: true });
  }
}

function enterEntrance(state) {
  if (!state.active || state.leaving) return false;
  stopTimers(state);
  state.leaving = true;
  state.dialog.dataset.leaving = "true";
  state.flow?.setPhase("reveal");
  if (state.still || document.hidden) finishEntrance(state);
  else later(state, 800, () => finishEntrance(state));
  return true;
}

function pauseEntrance(state) {
  if (state.leaving) finishEntrance(state, false);
  else settleReady(state, false, true);
}

function resumeEntrance(state) {
  if (state.suspended && !document.hidden) settleReady(state);
}

function changeMotion(state) {
  if (state.leaving) finishEntrance(state);
  else settleReady(state, false, document.hidden || state.suspended);
}

function playEntrance(state, automatic) {
  if (state.disposed || state.active || document.hidden) return false;
  if (document.querySelector("dialog[open]")) return false;
  state.returnFocus = automatic ? document.querySelector("#main") : document.activeElement;
  state.leaving = false;
  state.suspended = false;
  state.dialog.removeAttribute("data-leaving");
  setMotion(state);
  setPhase(state, state.still ? "ready" : "hearts", true);
  try { state.dialog.showModal(); } catch { return false; }
  state.active = true;
  document.documentElement.dataset.introActive = "true";
  state.dialog.querySelector(".entrance-enter").focus({ preventScroll: true });
  announceState();
  syncFlow(state);
  scheduleCycle(state);
  return true;
}

function listenEntrance(state, events) {
  const options = { signal: events.signal };
  const dialog = state.dialog;
  dialog.querySelector(".entrance-enter").addEventListener("click", () => {
    enterEntrance(state);
  }, options);
  dialog.querySelector(".entrance-skip").addEventListener("click", () => {
    settleReady(state, true);
  }, options);
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    settleReady(state, true);
  }, options);
  dialog.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    settleReady(state, true);
  }, options);
  dialog.addEventListener("close", () => {
    if (!dialog.open) finishEntrance(state, false);
  }, options);
  window.addEventListener("hashchange", () => {
    if (!shouldPlayEntrance(location.hash)) finishEntrance(state, false);
  }, options);
  window.addEventListener("pagehide", () => pauseEntrance(state), options);
  window.addEventListener("pageshow", () => resumeEntrance(state), options);
  window.addEventListener("journal:motion", () => changeMotion(state), options);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseEntrance(state);
    else resumeEntrance(state);
  }, options);
}

export function createEntranceController(dialog, flow = null) {
  const state = { dialog, flow, active: false, disposed: false, timers: new Set(),
    returnFocus: null, leaving: false, suspended: false, still: false,
    copyText: null, flowMode: null };
  const events = new AbortController();
  listenEntrance(state, events);
  return {
    play: (automatic = false) => playEntrance(state, automatic),
    enter: () => enterEntrance(state),
    skip: () => settleReady(state, true),
    finish: (restoreFocus = true) => finishEntrance(state, restoreFocus),
    dispose() {
      if (state.disposed) return;
      state.disposed = true;
      events.abort();
      finishEntrance(state, false);
      state.flow?.dispose();
      dialog.remove();
    }
  };
}

function entranceDialog() {
  const dialog = document.createElement("dialog");
  dialog.id = "love-entrance";
  dialog.className = "love-entrance";
  dialog.setAttribute("closedby", "none");
  dialog.setAttribute("aria-labelledby", "entrance-title");
  dialog.setAttribute("aria-describedby", "entrance-caption entrance-hint");
  dialog.innerHTML = `
    <button class="entrance-skip" type="button">跳过本轮</button>
    <div class="entrance-copy">
      <span class="entrance-eyebrow" translate="no">LONGLONG &amp; JINGJING</span>
      <h2 id="entrance-title">万千心动，都奔向你。</h2>
      <p id="entrance-caption" class="entrance-caption">在所有可能里，我们选择了彼此。</p>
    </div>
    <button class="entrance-enter" type="button">进入我们的故事</button>
    <p id="entrance-hint" class="entrance-hint">轻点进入，让故事继续。</p>`;
  dialog.prepend(makeEntranceScene());
  return dialog;
}

function openMountedEntrance(play) {
  const root = document.documentElement;
  const boot = root.dataset.entranceBoot;
  const loading = document.querySelector("#entrance-loading");
  if (["entered", "bypassed"].includes(boot)) return;
  if (boot === "waiting" && loading && !loading.open) {
    root.dataset.entranceBoot = "entered";
    return;
  }
  if (!shouldPlayEntrance(location.hash)) {
    if (boot === "waiting") root.dataset.entranceBoot = "bypassed";
    return;
  }
  if (play(true) && boot === "waiting") {
    root.dataset.entranceBoot = "handed";
    loading?.removeAttribute("open");
  }
}

const mountedEntrances = new WeakMap();

function createMountedController() {
  const dialog = entranceDialog();
  if (typeof dialog.showModal !== "function") return null;
  document.body.append(dialog);
  return createEntranceController(dialog, createHeartFlow(dialog.querySelector(".entrance-flow")));
}

export function mountEntrance() {
  const replay = document.querySelector("#entrance-replay");
  if (!replay || mountedEntrances.has(replay) || document.querySelector("#love-entrance")) return;
  let controller, disposed = false, attempted = false;
  const play = (automatic = false) => {
    if (disposed || document.hidden || document.querySelector("dialog[open]")) return false;
    controller ||= createMountedController();
    return controller?.play(automatic) || false;
  };
  replay.hidden = false;
  const replayOpening = () => play();
  replay.addEventListener("click", replayOpening);
  const opening = () => {
    if (attempted || document.hidden || disposed) return;
    attempted = true;
    document.removeEventListener("visibilitychange", opening);
    openMountedEntrance(play);
  };
  document.addEventListener("visibilitychange", opening);
  const frame = requestAnimationFrame(opening);
  const handle = {
    play, enter: () => controller?.enter() || false,
    skip: () => controller?.skip(),
    finish: restoreFocus => controller?.finish(restoreFocus),
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", opening);
      replay.removeEventListener("click", replayOpening);
      replay.hidden = true;
      controller?.dispose();
      mountedEntrances.delete(replay);
    }
  };
  mountedEntrances.set(replay, handle);
  return handle;
}
