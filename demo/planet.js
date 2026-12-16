import { spherePoints, projectPoint, planetPage } from "./planet-model.js";
import { setSamplePhoto } from "./sample-photo.js";
import { previewPhotoURL } from "./photo-variant.js";

const markup = `<div class="planet-layout">
  <div class="planet-stage" tabindex="0" aria-label="旋转回忆星球"
    data-english-label="Rotate memory planet">
    <div class="planet-orbit" aria-hidden="true"></div><div class="planet-sphere"></div>
    <div class="planet-nodes"></div>
  </div>
  <section class="planet-journal">
    <p class="section-kicker" translate="no">OUR CONSTELLATION</p>
    <h2 data-english-text="Every memory is a little star">每一段回忆，都是一颗星。</h2>
    <p class="muted" data-english-text="Drag or use the arrow keys to rotate. On touch, start by swiping sideways.">
      拖动星球或使用方向键旋转。触屏请先横向滑动。</p>
    <div class="room-actions">
      <button type="button" class="text-button" data-rotate="-1"
        data-english-text="Rotate left">向左转</button>
      <button type="button" class="text-button" data-rotate="1"
        data-english-text="Rotate right">向右转</button>
      <button type="button" class="text-button" data-planet-reset
        data-english-text="Reset view">重置视角</button>
    </div>
    <div class="planet-list"></div>
    <div class="room-actions planet-pages">
      <button class="text-button" type="button" data-planet-page="-1"
        data-english-text="Previous">上一页</button>
      <span data-planet-count translate="no"></span>
      <button class="text-button" type="button" data-planet-page="1"
        data-english-text="Next">下一页</button>
    </div>
  </section>
</div>`;

function makeNode(note, open, urls) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "planet-dot";
  button.setAttribute("aria-label", note.title);
  button.setAttribute("translate", "no");
  button.tabIndex = -1;
  const asset = note.assets?.[0];
  if (note.photo || asset?.blob || /^\/api\/photos\/[\w-]+$/.test(asset?.url || "")) {
    const image = document.createElement("img");
    image.alt = "";
    image.loading = "lazy";
    if (note.photo) setSamplePhoto(image, note.photo, "72px");
    else image.src = previewPhotoURL(asset, urls);
    button.append(image);
  } else button.textContent = "♡";
  button.addEventListener("click", () => open(note));
  return button;
}

function drawOrbit(state) {
  state.points.forEach((point, i) => {
    const p = projectPoint(point, state.yaw, state.pitch);
    const node = state.dots[i];
    node.hidden = p.depth < 0;
    node.style.left = p.x + "%";
    node.style.top = p.y + "%";
    node.style.zIndex = String(Math.round(p.depth * 100) + 100);
    node.style.setProperty("--dot-scale", String(p.scale));
  });
}

function drawList(state, notes) {
  const items = notes.map(note => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "planet-list-item";
    const title = document.createElement("strong");
    title.textContent = note.title;
    if (!note.voices) title.setAttribute("translate", "no");
    const subtitle = document.createElement("span");
    const type = note.voices ? ["示例", "Sample"] : note.published ? ["公开", "Public"] :
      ["私密", "Private"];
    subtitle.dataset.englishText = (note.date || "") + " · " + type[1];
    subtitle.textContent = (note.date || "") + " · " + type[0];
    button.append(title, subtitle);
    button.addEventListener("click", () => state.open(note));
    return button;
  });
  state.list.replaceChildren(...items);
}

function draw(state) {
  const page = planetPage(state.notes, state.page);
  state.page = page.page;
  state.points = spherePoints(page.notes.length);
  state.urls.splice(0).forEach(url => URL.revokeObjectURL(url));
  state.dots = page.notes.map(note => makeNode(note, value => {
    if (!state.suppressClick) state.open(value);
  }, state.urls));
  state.root.querySelector(".planet-nodes").replaceChildren(...state.dots);
  drawOrbit(state);
  drawList(state, page.notes);
  const count = state.root.querySelector("[data-planet-count]");
  count.textContent = (page.page + 1) + " / " + page.pages;
  state.root.querySelector('[data-planet-page="-1"]').disabled = page.page === 0;
  state.root.querySelector('[data-planet-page="1"]').disabled = page.page + 1 >= page.pages;
}

function rotate(state, yaw, pitch = 0) {
  state.yaw = (state.yaw + yaw) % (Math.PI * 2);
  state.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, state.pitch + pitch));
  drawOrbit(state);
}

function queueRotation(state, yaw, pitch) {
  state.dragYaw = (state.dragYaw || 0) + yaw;
  state.dragPitch = (state.dragPitch || 0) + pitch;
  if (state.frame != null) return;
  state.frame = requestAnimationFrame(() => {
    state.frame = null;
    const dx = state.dragYaw, dy = state.dragPitch;
    state.dragYaw = state.dragPitch = 0;
    if (!state.root.closest("[hidden]") && !document.hidden) rotate(state, dx, dy);
  });
}

function bindOrbit(state) {
  const stage = state.root.querySelector(".planet-stage");
  let drag;
  stage.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    state.suppressClick = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, distance: 0,
      touch: event.pointerType === "touch", startX: event.clientX, startY: event.clientY };
  });
  stage.addEventListener("pointermove", event => {
    if (!drag || drag.id !== event.pointerId || drag.scrolling) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    drag.distance += Math.abs(dx) + Math.abs(dy);
    if (drag.distance > 6) {
      if (drag.touch && !state.suppressClick &&
        Math.abs(event.clientY - drag.startY) >= Math.abs(event.clientX - drag.startX)) {
        drag.scrolling = true;
        return;
      }
      stage.setPointerCapture(event.pointerId);
      state.suppressClick = true;
      queueRotation(state, dx * .012, dy * .012);
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  const end = () => { drag = null; setTimeout(() => { state.suppressClick = false; }, 0); };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);
  stage.addEventListener("pointerleave", end);
  stage.addEventListener("keydown", event => {
    const direction = { ArrowLeft: [-.3, 0], ArrowRight: [.3, 0], ArrowUp: [0, -.2],
      ArrowDown: [0, .2] }[event.key];
    if (direction) { event.preventDefault(); rotate(state, ...direction); }
  });
}

function focusFirstEntry(list) {
  const first = list.firstElementChild;
  if (!first) return;
  list.scrollTop = 0;
  first.focus({ preventScroll: true });
  const { top, bottom } = first.getBoundingClientRect();
  const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingBlockStart) || 0;
  // Scroll the page, not the nested list, if the entry or its focus ring would be clipped.
  if (top < inset + 4 || bottom > window.innerHeight) {
    list.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
  }
}

export function mountPlanet(root, open) {
  if (!root) return () => {};
  root.innerHTML = markup;
  const state = { root, open, list: root.querySelector(".planet-list"),
    notes: [], page: 0, yaw: .7, pitch: .15, points: [],
    dots: [], urls: [] };
  bindOrbit(state);
  for (const button of root.querySelectorAll("[data-rotate]")) {
    button.addEventListener("click", () => rotate(state, Number(button.dataset.rotate) * .6));
  }
  root.querySelector("[data-planet-reset]").addEventListener("click", () => {
    state.yaw = .7; state.pitch = .15; drawOrbit(state);
  });
  for (const button of root.querySelectorAll("[data-planet-page]")) {
    button.addEventListener("click", () => {
      state.page += Number(button.dataset.planetPage);
      draw(state);
      // The list has its own scroll position. Move to the first entry only on navigation.
      focusFirstEntry(state.list);
    });
  }
  draw(state);
  return notes => { state.notes = notes; state.page = 0; draw(state); };
}
