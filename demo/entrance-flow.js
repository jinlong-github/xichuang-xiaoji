const tau = Math.PI * 2;
const openingStyle = { ring: .18, streams: .8, drops: .15, meeting: .3, dust: .25,
  detail: 1, speed: 1 };
const phases = {
  hearts: openingStyle,
  hands: { ring: .16, streams: 1, drops: .22, meeting: .75, dust: .4, detail: 1, speed: 1 },
  together: { ring: .13, streams: .12, drops: .22, meeting: .1, dust: .85, detail: 1, speed: .6 },
  ready: { ring: .11, streams: .018, drops: .14, meeting: .025, dust: .65, detail: 0, speed: .32 },
  dissolve: openingStyle,
  reveal: { ring: .025, streams: 0, drops: 0, meeting: 0, dust: .12, detail: 0, speed: .45 }
};
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = value => Math.max(0, Math.min(1, finite(value)));
const cycle = value => ((finite(value) % 1) + 1) % 1;
const mix = (from, to, amount) => from + (to - from) * amount;
const ease = value => { const t = clamp(value); return t * t * (3 - 2 * t); };

// Unit heart: x spans -1..1; y points downward, with its tip at 1.
export function heartPoint(progress) {
  const angle = cycle(progress) * tau;
  const sine = Math.sin(angle);
  const height = 13 * Math.cos(angle) - 5 * Math.cos(2 * angle)
    - 2 * Math.cos(3 * angle) - Math.cos(4 * angle);
  return { x: sine * sine * sine, y: -height / 17 };
}

// Both incoming streams end at the origin, projected onto the joined hands.
export function streamPoint(progress, side = 1) {
  const t = clamp(progress);
  const u = 1 - t;
  const direction = side < 0 ? -1 : 1;
  return {
    x: direction * (1.24 * u ** 3 + 3 * .75 * u * u * t + 3 * .4 * u * t * t),
    y: .22 * u ** 3 - 3 * .3 * u * u * t + 3 * .2 * u * t * t
  };
}

function readyAttribute(canvas, ready) {
  try { canvas?.setAttribute?.("data-ready", ready ? "true" : "false"); }
  catch { /* Readiness is decorative and must not block the opening controls. */ }
}

function emptyFlow(canvas) {
  readyAttribute(canvas, false);
  const noop = () => {};
  return { start: noop, setPhase: noop, stop: noop, dispose: noop };
}

function glowSprite(canvas) {
  try {
    const image = canvas.ownerDocument?.createElement?.("canvas");
    if (!image) return null;
    image.width = image.height = 64;
    const context = image.getContext("2d");
    if (!context?.createRadialGradient) return null;
    const light = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    light.addColorStop(0, "rgba(255,215,231,.85)");
    light.addColorStop(.14, "rgba(248,165,202,.55)");
    light.addColorStop(.4, "rgba(233,111,167,.18)");
    light.addColorStop(1, "rgba(228,126,169,0)");
    context.fillStyle = light;
    context.fillRect(0, 0, 64, 64);
    return image;
  } catch {
    return null;
  }
}

function flowLayout(canvas, view) {
  const box = canvas.getBoundingClientRect?.() || {};
  const width = Math.max(1, finite(box.width || canvas.clientWidth || view.innerWidth, 1));
  const height = Math.max(1, finite(box.height || canvas.clientHeight || view.innerHeight, 1));
  const mobile = width < 700 || height < 500;
  const portrait = width < height;
  const widthCap = !portrait && height < 500 ? .46 : .58;
  const budget = mobile ? 1100000 : 3000000;
  const requested = Math.max(.1, finite(view.devicePixelRatio, 1));
  const ratio = Math.min(2, requested, Math.sqrt(budget / (width * height)),
    16384 / width, 16384 / height);
  return { width, height, ratio, mobile, count: mobile ? 38 : 66,
    samples: mobile ? 88 : 136, cx: width * .5, cy: height * (portrait ? .535 : .505),
    rx: Math.min(width * (mobile ? .43 : .33), height * widthCap),
    ry: height * (portrait ? .3 : .35) };
}

function project(layout, kind, progress) {
  if (kind === "ring") {
    const point = heartPoint(progress);
    return { x: layout.cx + point.x * layout.rx, y: layout.cy + point.y * layout.ry };
  }
  const point = streamPoint(progress, kind === "left" ? -1 : 1);
  return { x: layout.cx + point.x * layout.width * .5,
    y: layout.height * (.52 + point.y) };
}

function createPath(layout, context, kind) {
  const count = layout.samples;
  const closed = kind === "ring";
  const raw = Array.from({ length: count + 1 }, (_, i) => project(layout, kind, i / count));
  const points = raw.map((point, i) => {
    const before = raw[closed ? (i - 1 + count) % count : Math.max(0, i - 1)];
    const after = raw[closed ? (i + 1) % count : Math.min(count, i + 1)];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const distance = Math.hypot(dx, dy) || 1;
    return { ...point, nx: -dy / distance, ny: dx / distance };
  });
  const gradient = context.createLinearGradient(0, layout.height * .2,
    layout.width, layout.height * .8);
  gradient.addColorStop(0, "#b85c93");
  gradient.addColorStop(.32, "#efa5c1");
  gradient.addColorStop(.65, "#df85b7");
  gradient.addColorStop(1, "#bf719d");
  return { points, count, closed, kind, gradient, layout };
}

function onPath(path, progress, lane, time) {
  const t = path.closed ? cycle(progress) : clamp(progress);
  const index = t * path.count;
  const first = Math.min(path.count - 1, Math.floor(index));
  const a = path.points[first];
  const b = path.points[first + 1];
  const fraction = index - first;
  const amplitude = path.layout.mobile ? 3.6 : 5.4;
  const spiral = path.closed ? 0 : Math.sin(t * tau * 2.2 - time * 1.6 + lane * 1.15)
    * (path.layout.mobile ? 12 : 22) * (1 - t * .55);
  const wave = lane * (path.layout.mobile ? 2.6 : 3.8)
    + Math.sin(t * tau * 3 - time * 1.1 + lane * .5) * amplitude
    + Math.sin(t * tau * 7 - time * 1.8) * amplitude * .18 + spiral;
  const taper = path.closed ? Math.abs(Math.sin(t * tau)) ** 1.35 : Math.sin(Math.PI * t);
  const offset = wave * taper;
  const breath = path.closed ? 1 + Math.sin(time * .9) * .012 : 1;
  return {
    x: path.layout.cx + (mix(a.x, b.x, fraction) - path.layout.cx) * breath
      + mix(a.nx, b.nx, fraction) * offset,
    y: path.layout.cy + (mix(a.y, b.y, fraction) - path.layout.cy) * breath
      + mix(a.ny, b.ny, fraction) * offset
  };
}

function edgeLight(layout, point) {
  const x = point.x / layout.width;
  const y = point.y / layout.height;
  const side = ease((Math.abs(x - .5) - .2) / .16);
  const top = ease((y - .24) / .1);
  return side * top * (1 - ease((y - .77) / .1) * (1 - side));
}

function tracePath(context, path, lane, time, from, to) {
  context.beginPath();
  const steps = Math.max(8, Math.ceil(path.count * (to - from)));
  for (let i = 0; i <= steps; i++) {
    const point = onPath(path, mix(from, to, i / steps), lane, time);
    if (i) context.lineTo(point.x, point.y);
    else context.moveTo(point.x, point.y);
  }
}

function drawRibbon(state, path, lane, time, opacity, from = 0, to = 1) {
  if (path.closed) opacity *= edgeLight(state.layout, onPath(path, (from + to) / 2, lane, time));
  if (opacity < .025) return;
  const context = state.context;
  tracePath(context, path, lane, time, from, to);
  context.strokeStyle = path.gradient;
  const scale = (state.layout.mobile ? .78 : 1)
    * (path.closed ? 1 : 1 + Math.sin(time * .8 + lane) * .16);
  for (const [width, alpha] of [[30, .008], [17, .019], [6.4, .06], [1.3, .22]]) {
    context.lineWidth = width * scale;
    context.globalAlpha = opacity * alpha;
    context.stroke();
  }
}

function drawGlow(state, point, size, opacity) {
  const context = state.context;
  context.globalAlpha = opacity;
  if (state.sprite) {
    context.drawImage(state.sprite, point.x - size / 2, point.y - size / 2, size, size);
  } else {
    context.beginPath();
    context.strokeStyle = "#ffd2e6";
    context.lineWidth = 1.2;
    context.moveTo(point.x, point.y);
    context.lineTo(point.x + .1, point.y + .1);
    context.stroke();
  }
}

function drawTrail(state, path, index, time, opacity) {
  if (opacity < .025) return;
  const context = state.context;
  const head = cycle(index * .61803398875 + time * (path.closed ? .075 : .15));
  const length = path.closed ? .075 + (index % 4) * .013 : Math.min(head, .16);
  const lane = ((index % 7) - 3) * .53;
  context.strokeStyle = index % 3 ? "#f4b0d1" : "#ef9ebf";
  for (let step = 1; step <= 7; step++) {
    const before = onPath(path, head - length + length * (step - 1) / 7, lane, time);
    const after = onPath(path, head - length + length * step / 7, lane, time);
    context.beginPath();
    context.moveTo(before.x, before.y);
    context.lineTo(after.x, after.y);
    context.lineWidth = .35 + step * .13;
    const visible = path.closed ? edgeLight(state.layout, after) : 1;
    context.globalAlpha = opacity * visible * (step / 7) ** 2 * .44;
    context.stroke();
  }
  if (index % 4 === 0) {
    const point = onPath(path, head, lane, time);
    const visible = path.closed ? edgeLight(state.layout, point) : 1;
    drawGlow(state, point, state.layout.mobile ? 12 : 18, opacity * visible * .55);
  }
}

function drawHeartDrop(state, path, progress, size, time, opacity) {
  const point = onPath(path, progress, .4, time);
  opacity *= edgeLight(state.layout, point);
  if (opacity < .025) return;
  const next = onPath(path, progress + .003, .4, time);
  const angle = Math.atan2(next.y - point.y, next.x - point.x) - Math.PI / 2;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const context = state.context;
  drawGlow(state, point, size * 5, opacity * .35);
  context.beginPath();
  for (let i = 0; i <= 24; i++) {
    const shape = heartPoint(i / 24);
    const x = point.x + (shape.x * cosine - shape.y * sine) * size;
    const y = point.y + (shape.x * sine + shape.y * cosine) * size;
    if (i) context.lineTo(x, y);
    else context.moveTo(x, y);
  }
  context.closePath();
  context.fillStyle = "#f4abc9";
  context.globalAlpha = opacity * .75;
  context.fill();
}

function styleAt(state) {
  const target = phases[state.phase];
  const duration = state.phase === "dissolve" ? 4 : state.phase === "reveal" ? .6 : 1.2;
  const blend = ease((state.elapsed - state.changedAt) / duration);
  return Object.fromEntries(Object.keys(target).map(key =>
    [key, mix(state.previous[key], target[key], blend)]));
}

function detailOpacity(index, quiet, detail) {
  return index < quiet ? 1 : ease(detail);
}

function drawRibbons(state, time, style) {
  const lanes = state.layout.mobile ? 2 : 3;
  for (let i = 0; i < lanes; i++) {
    const from = cycle(.08 + i / lanes + time * .035);
    drawRibbon(state, state.paths.ring, i - 1, time, style.ring * .7, from, from + .12);
  }
  for (const kind of ["left", "right"]) {
    for (const lane of [-1.5, -.5, .5, 1.5]) {
      drawRibbon(state, state.paths[kind], lane, time, style.streams * .78);
    }
  }
}

function drawCurrent(state, time, style) {
  const quiet = state.layout.mobile ? 8 : 12;
  for (let i = 0; i < state.layout.count; i++) {
    const presence = detailOpacity(i, quiet, style.detail);
    if (!presence) continue;
    const kind = i % 6 === 0 ? "left" : i % 6 === 1 ? "right" : "ring";
    const opacity = kind === "ring" ? style.ring * 1.5 : style.streams;
    drawTrail(state, state.paths[kind], i, time, opacity * presence);
  }
  const drops = state.layout.mobile ? 3 : 5;
  for (let i = 0; i < drops; i++) {
    const presence = detailOpacity(i, 2, style.detail);
    const progress = cycle(.12 + i / drops + time * .075);
    drawHeartDrop(state, state.paths.ring, progress, 3.2 + i % 3, time, style.drops * presence);
  }
  drawGlow(state, { x: state.layout.cx, y: state.layout.height * .52 },
    state.layout.mobile ? 60 : 100, style.meeting * .45);
}

function drawStar(state, point, size, opacity) {
  const context = state.context;
  context.beginPath();
  context.moveTo(point.x - size, point.y);
  context.lineTo(point.x + size, point.y);
  context.moveTo(point.x, point.y - size * 1.3);
  context.lineTo(point.x, point.y + size * 1.3);
  context.strokeStyle = "#f7c8be";
  context.lineWidth = .65;
  context.globalAlpha = opacity;
  context.stroke();
}

function drawDust(state, time, style) {
  const count = state.layout.mobile ? 16 : 24;
  for (let i = 0; i < count; i++) {
    const presence = detailOpacity(i, state.layout.mobile ? 10 : 16, style.detail);
    if (!presence) continue;
    const progress = cycle(i * .381966 + time * (.018 + i % 3 * .002));
    const side = i % 2 ? -1 : 1;
    const lane = .29 + cycle(i * .618034) * .17;
    const point = {
      x: state.layout.width * (.5 + side * lane)
        + Math.sin(time * .28 + i) * (state.layout.mobile ? 3 : 8),
      y: state.layout.height * (.84 - progress * .52)
    };
    const pulse = .5 + Math.sin(time * .6 + i) ** 2 * .5;
    const alpha = style.dust * presence * Math.sin(progress * Math.PI) ** 2 * pulse;
    const large = i % 5 === 0;
    const size = large ? (state.layout.mobile ? 28 : 42) : 5 + i % 4 * 2;
    drawGlow(state, point, size, alpha * (large ? .23 : .6));
    if (i % 7 === 0) drawStar(state, point, 1.3 + i % 3 * .4, alpha * .55);
  }
}

function paint(state) {
  const { context, layout } = state;
  context.setTransform(layout.ratio, 0, 0, layout.ratio, 0, 0);
  context.clearRect(0, 0, layout.width, layout.height);
  context.save();
  context.globalCompositeOperation = "screen";
  context.lineCap = "round";
  context.lineJoin = "round";
  const time = state.still ? 5.8 : state.motion;
  const style = state.still ? phases.ready : styleAt(state);
  drawRibbons(state, time, style);
  drawCurrent(state, time, style);
  drawDust(state, state.still ? 5.8 : state.elapsed, style);
  context.restore();
}

function measure(state) {
  const layout = flowLayout(state.canvas, state.view);
  state.canvas.width = Math.max(1, Math.round(layout.width * layout.ratio));
  state.canvas.height = Math.max(1, Math.round(layout.height * layout.ratio));
  state.context.setTransform(layout.ratio, 0, 0, layout.ratio, 0, 0);
  state.layout = layout;
  state.paths = Object.fromEntries(["ring", "left", "right"].map(kind =>
    [kind, createPath(layout, state.context, kind)]));
  if (!state.sprite) state.sprite = glowSprite(state.canvas);
}

function stopFlow(state) {
  state.active = false;
  state.still = false;
  state.ready = false;
  readyAttribute(state.canvas, false);
  try {
    if (state.frame !== null) state.view.cancelAnimationFrame?.(state.frame);
  } catch { /* A detached view must not block the opening controls. */ }
  state.frame = null;
  state.last = null;
  state.paintedAt = null;
  try {
    state.context.setTransform(1, 0, 0, 1, 0, 0);
    state.context.clearRect(0, 0, state.canvas.width, state.canvas.height);
  } catch { /* A lost drawing context is already inactive. */ }
}

function render(state, resize = false) {
  try {
    if (resize) measure(state);
    paint(state);
    if (!state.ready) readyAttribute(state.canvas, true);
    state.ready = true;
    return true;
  } catch {
    state.failed = true;
    stopFlow(state);
    return false;
  }
}

function schedule(state) {
  if (!state.active || state.disposed || !state.view.requestAnimationFrame) return;
  try {
    state.frame = state.view.requestAnimationFrame(timestamp => {
      state.frame = null;
      if (!state.active || state.disposed) return;
      const now = finite(timestamp, state.last ?? 0);
      const delta = state.last === null ? 0 : Math.max(0, now - state.last) / 1000;
      state.elapsed += delta;
      const style = styleAt(state);
      state.motion += delta * style.speed;
      state.last = now;
      const interval = mix(50, state.layout.mobile ? 1000 / 30 : 1000 / 60, style.detail);
      if (state.paintedAt === null || now - state.paintedAt >= interval - .5) {
        state.paintedAt = now;
        if (!render(state)) return;
      }
      schedule(state);
    });
  } catch {
    state.failed = true;
    stopFlow(state);
  }
}

function startFlow(state, still) {
  if (state.disposed || state.failed) return;
  stopFlow(state);
  state.elapsed = 0;
  state.motion = 0;
  state.changedAt = 0;
  state.previous = phases[state.phase];
  state.still = Boolean(still);
  state.active = !state.still;
  if (render(state, true) && !state.still) schedule(state);
}

export function createHeartFlow(canvas) {
  let context;
  try { context = canvas?.getContext?.("2d", { alpha: true }); }
  catch { return emptyFlow(canvas); }
  if (!context) return emptyFlow(canvas);
  const view = canvas.ownerDocument?.defaultView || globalThis.window || globalThis;
  const state = { canvas, context, view, phase: "hearts", previous: phases.hearts,
    elapsed: 0, motion: 0, changedAt: 0, last: null, paintedAt: null, frame: null,
    active: false, still: false,
    disposed: false, failed: false, ready: false, sprite: null, layout: null, paths: null };
  const resize = () => {
    if (!state.disposed && !state.failed && (state.active || state.still)) render(state, true);
  };
  try { view.addEventListener?.("resize", resize, { passive: true }); }
  catch { /* start still measures the current canvas size. */ }
  return {
    start(still = false) { startFlow(state, still); },
    setPhase(phase) {
      if (state.disposed || !Object.hasOwn(phases, phase)) return;
      state.previous = styleAt(state);
      state.phase = phase;
      state.changedAt = state.elapsed;
    },
    stop() { stopFlow(state); },
    dispose() {
      if (state.disposed) return;
      stopFlow(state);
      state.disposed = true;
      try { view.removeEventListener?.("resize", resize); }
      catch { /* The owner view may already have been detached. */ }
      state.paths = null;
      state.sprite = null;
    }
  };
}
