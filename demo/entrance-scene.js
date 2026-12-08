const heartPath = "M48 83 15 52C-10 26 24 0 48 28 72 0 106 26 81 52Z";

const hearts = [
  [21, 22, 25, -16], [126, 13, 14, 15], [287, 34, 31, 17], [343, 8, 13, -22],
  [82, 105, 12, -25], [213, 91, 21, 14], [317, 154, 16, -13],
  [18, 176, 31, -16], [113, 207, 19, 23], [256, 178, 14, 16], [351, 216, 22, -17],
  [64, 296, 25, -17], [170, 287, 14, 16], [289, 270, 33, 21],
  [15, 367, 14, 12], [125, 364, 21, -22], [232, 341, 25, -12], [343, 346, 16, 23]
];

const heartTile = hearts.map(([x, y, size, angle], i) => {
  const format = i % 3 === 0 ? 'class="entrance-heart-solid"' : "";
  return `<use href="#entrance-asset-heart" x="${x}" y="${y}" width="${size}" height="${size}"
    ${format} transform="rotate(${angle} ${x + size / 2} ${y + size / 2})"/>`;
}).join("");

const portalMarkup = `
<svg class="entrance-heartfield" focusable="false">
  <defs>
    <symbol id="entrance-asset-heart" viewBox="0 0 97 97">
      <path d="${heartPath}"/>
    </symbol>
    <pattern id="entrance-asset-heart-tile" width="380" height="401" patternUnits="userSpaceOnUse">
      ${heartTile}
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#entrance-asset-heart-tile)"/>
</svg>
<div class="entrance-orbit"></div>
<svg class="entrance-portal" viewBox="0 0 100 100" focusable="false">
  <defs>
    <linearGradient id="entrance-asset-neon" x1="0%" y1="0%" x2="90%" y2="100%">
      <stop stop-color="#9c76ff"/>
      <stop offset=".44" stop-color="#ff61c2"/>
      <stop offset=".76" stop-color="#ffe0f0"/>
      <stop offset="1" stop-color="#e3b3ff"/>
    </linearGradient>
  </defs>
  <path class="entrance-portal-halo" stroke="url(#entrance-asset-neon)" d="${heartPath}"/>
  <path class="entrance-portal-line" stroke="url(#entrance-asset-neon)" d="${heartPath}"/>
</svg>`;

const duetMarkup = `
<svg class="entrance-duet" viewBox="0 0 600 270" focusable="false">
  <defs>
    <linearGradient id="entrance-asset-duet" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop stop-color="#ff59b8"/><stop offset=".48" stop-color="#ffdbed"/>
      <stop offset="1" stop-color="#a88bff"/>
    </linearGradient>
  </defs>
  <g fill="none" stroke="url(#entrance-asset-duet)" stroke-linecap="round">
    <path class="entrance-duet-left" pathLength="100"
      d="M12 50 C164 -25 181 218 300 135 C415 56 463 105 580 212"/>
    <path class="entrance-duet-right" pathLength="100"
      d="M588 50 C436 -25 419 218 300 135 C185 56 137 105 20 212"/>
  </g>
  <g class="entrance-contact">
    <circle cx="300" cy="135" r="19"/><circle cx="300" cy="135" r="31"/>
  </g>
</svg>
<svg class="entrance-title-seal" viewBox="0 0 180 28" focusable="false">
  <path d="M2 14h55m66 0h55M73 14h6m22 0h6" stroke="currentColor" fill="none"/>
  <use href="#entrance-asset-heart" x="81" y="4" width="18" height="20"/>
</svg>`;

const sceneMarkup = `
<div class="entrance-ambient"></div>
<svg class="entrance-art" viewBox="0 0 1122 1402" aria-hidden="true" focusable="false">
  <defs>
    <image id="entrance-asset-film" href="assets/entrance-cinematic.webp"
      x="0" y="0" width="1122" height="1402" preserveAspectRatio="xMidYMid meet"/>
    <radialGradient id="entrance-asset-reveal-light">
      <stop offset=".62" stop-color="#fff"/>
      <stop offset=".79" stop-color="#fff" stop-opacity=".9"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <mask id="entrance-asset-film-mask" maskUnits="userSpaceOnUse"
      x="0" y="0" width="1122" height="1402" style="mask-type:alpha">
      <circle class="entrance-film-window" cx="536" cy="714" r="1120"
        fill="url(#entrance-asset-reveal-light)"/>
    </mask>
  </defs>
  <g class="entrance-film-camera">
    <g class="entrance-film" mask="url(#entrance-asset-film-mask)">
      <use href="#entrance-asset-film"/>
    </g>
  </g>
</svg>
${portalMarkup}
${duetMarkup}
<canvas class="entrance-flow" aria-hidden="true"></canvas>
<div class="entrance-vignette"></div>`;

let sceneNumber = 0;

export function makeEntranceScene() {
  const scene = document.createElement("div");
  scene.className = "entrance-scene";
  scene.setAttribute("aria-hidden", "true");
  const prefix = "entrance-scene-" + ++sceneNumber;
  scene.innerHTML = sceneMarkup.replaceAll("entrance-asset", prefix);
  return scene;
}
