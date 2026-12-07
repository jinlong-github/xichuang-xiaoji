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
