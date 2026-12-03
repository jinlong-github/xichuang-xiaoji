// Shared screen-space lighting for the flowing heart and the reflected water.
const tau = 2 * Math.PI;
const clamp = value => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
const ease = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
const wrap = value => ((value % 1) + 1) % 1;

export function ringVisibility(layout, point, opening = 0) {
  const x = point.x / layout.width;
  const y = point.y / layout.height;
  const edge = ease((Math.abs(x - .5) - .17) / .15);
  const clear = ease((y - .24) / .10) * (1 - ease((y - .79) / .10));
  const core = .06 + .94 * ease(opening);
  return clear * (edge + (1 - edge) * core);
}

// Drops materialize at the edge, then disappear into the joined hands.
export function streamVisibility(progress) {
  return ease(progress / .12) * (1 - ease((progress - .83) / .17));
}

export function ripplePoint(layout, progress, angle, time = 0) {
  const p = clamp(progress);
  const spread = Math.min(layout.width * .48, layout.height * .78);
  const rx = spread * (.10 + .90 * p);
  const ry = Math.min(layout.height * .055, rx * .14);
  const wave = 1 + .018 * Math.sin(angle * 7 + time * 1.4 + p * 8);
  return {
    x: layout.width * .5 + rx * Math.cos(angle) * wave,
    y: layout.height * (.735 + .064 * p) + ry * Math.sin(angle) * wave
  };
}

function traceRipple(context, layout, progress, from, to, time) {
  const steps = layout.mobile ? 20 : 32;
  context.beginPath();
  for (let i = 0; i <= steps; i++) {
    const angle = from + (to - from) * i / steps;
    const { x, y } = ripplePoint(layout, progress, angle, time);
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
}

function drawRipple(context, layout, progress, time, opacity, index) {
  // Broken arcs and two stroke widths create a reflected, rather than solid, ring.
  const sweep = tau * (.18 + .06 * (index % 3));
  const shift = time * .09 + index * 1.8;
  const strength = opacity * Math.sin(Math.PI * progress) ** 2;
  if (strength < .003) return;
  for (const side of [0, Math.PI]) {
    const from = shift + side;
    traceRipple(context, layout, progress, from, from + sweep, time);
    context.strokeStyle = "#c367a3";
    context.globalAlpha = strength * .28;
    context.lineWidth = layout.mobile ? 3 : 5;
    context.stroke();
    context.strokeStyle = index % 2 ? "#ffc5d4" : "#f899bf";
    context.globalAlpha = strength * .68;
    context.lineWidth = layout.mobile ? .65 : 1.1;
    context.stroke();
  }
}

export function paintWater(context, layout, time, opacity) {
  const strength = clamp(opacity);
  if (strength === 0) return;
  const count = layout.mobile ? 4 : 6;
  for (let i = 0; i < count; i++) {
    // Every ripple fades to zero before wrapping; the animation clock never resets.
    const progress = wrap(time * .11 + i / count);
    drawRipple(context, layout, progress, time, strength, i);
  }
}
