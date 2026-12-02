const sceneMarkup = `
<canvas class="entrance-flow" aria-hidden="true"></canvas>
<div class="entrance-water-haze"></div>
<svg class="entrance-art" viewBox="0 0 1000 900" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="entrance-asset-rim" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#74536e"/><stop offset=".36" stop-color="#d9b29f"/>
      <stop offset=".68" stop-color="#c891a6"/><stop offset="1" stop-color="#62485c"/>
    </linearGradient>
    <linearGradient id="entrance-asset-jacket" x1="0" y1="0" x2="1" y2=".2">
      <stop stop-color="#080910"/><stop offset=".68" stop-color="#16121d"/>
      <stop offset="1" stop-color="#30212c"/>
    </linearGradient>
    <linearGradient id="entrance-asset-dress" x1="0" y1="0" x2="1" y2=".5">
      <stop stop-color="#33212f"/><stop offset=".32" stop-color="#1b1422"/>
      <stop offset="1" stop-color="#0b0a14"/>
    </linearGradient>
    <linearGradient id="entrance-asset-face" x1="0" y1="0" x2="1" y2=".1">
      <stop stop-color="#100d17"/><stop offset=".73" stop-color="#30202b"/>
      <stop offset="1" stop-color="#654451"/>
    </linearGradient>
    <linearGradient id="entrance-asset-face-two" x1="0" y1="0" x2="1" y2=".2">
      <stop stop-color="#61414f"/><stop offset=".36" stop-color="#2b1e2a"/>
      <stop offset="1" stop-color="#110e19"/>
    </linearGradient>
    <linearGradient id="entrance-asset-hands" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#c39a87"/><stop offset=".4" stop-color="#e6bcaa"/>
      <stop offset=".72" stop-color="#d3a295"/><stop offset="1" stop-color="#946777"/>
    </linearGradient>
    <radialGradient id="entrance-asset-hand-light">
      <stop stop-color="#d294a9" stop-opacity=".16"/>
      <stop offset=".32" stop-color="#b16a8f" stop-opacity=".08"/>
      <stop offset="1" stop-color="#97638c" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="entrance-asset-reveal">
      <stop offset=".61" stop-color="#fff"/>
      <stop offset=".79" stop-color="#fff" stop-opacity=".82"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="entrance-asset-wrist-fade">
      <stop offset=".43" stop-color="#fff"/>
      <stop offset=".72" stop-color="#fff" stop-opacity=".95"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="entrance-asset-reflection" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="#fff" stop-opacity=".4"/>
      <stop offset=".4" stop-color="#fff" stop-opacity=".13"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="entrance-asset-liquid" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#57364e" stop-opacity="0"/>
      <stop offset=".32" stop-color="#b87d94"/>
      <stop offset=".58" stop-color="#c49d92"/>
      <stop offset="1" stop-color="#6c476e" stop-opacity=".2"/>
    </linearGradient>
    <mask id="entrance-asset-reveal-mask" maskUnits="userSpaceOnUse"
      x="0" y="0" width="1000" height="900" style="mask-type:alpha">
      <circle class="entrance-reveal-window" cx="500" cy="450" r="680"
        fill="url(#entrance-asset-reveal)"/>
    </mask>
    <mask id="entrance-asset-wrist-mask" maskUnits="userSpaceOnUse"
      x="405" y="365" width="190" height="150" style="mask-type:alpha">
      <ellipse cx="500" cy="449" rx="77" ry="64" fill="url(#entrance-asset-wrist-fade)"/>
    </mask>
    <mask id="entrance-asset-reflection-mask" maskUnits="userSpaceOnUse"
      x="190" y="807" width="620" height="180" style="mask-type:alpha">
      <rect x="190" y="807" width="620" height="180" fill="url(#entrance-asset-reflection)"/>
    </mask>
    <filter id="entrance-asset-water-soft" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation="1.8 .7"/>
    </filter>
    <g id="entrance-asset-figures" stroke="url(#entrance-asset-rim)"
      stroke-width="1.15" stroke-opacity=".6" stroke-linejoin="round">
      <g class="entrance-person-one">
        <path d="m315 466 39 3-3 157-9 163-27 1-3-152Z" fill="#10101b"/>
        <path d="m352 469 39-3 1 163 8 161-28 1-15-151Z" fill="#14131f"/>
        <path d="m316 784 26 1 3 16 14 11q3 6-5 8l-44-1-2-12Z" fill="#0a0a12"/>
        <path d="m372 784 27-1 8 17 21 10q7 7-2 10h-53l-4-13Z" fill="#0b0a13"/>
        <path d="m332 500-6 123-2 143m48-261 4 119 12 142" fill="none"
          stroke="#86717d" stroke-opacity=".23"/>
        <path d="m348 222-4 29 18 24 20-21-9-31Z" fill="url(#entrance-asset-face)"/>
        <path d="m345 249-23 12-8 90 2 118q37 14 75-1l4-122-17-94-17 18Z"
          fill="#211b25"/>
        <path d="M342 248c-19 5-44 18-54 35-12 29-16 68-17 108l-5 55
          18 7 15-58 10-44 5 116 37 9 5-204Z" fill="url(#entrance-asset-jacket)"/>
        <path d="m379 249 29 20q13 7 20 31l17 63 33 57-15 15-44-61-22-46
          -5 141-28 7 5-203Z" fill="url(#entrance-asset-jacket)"/>
        <path d="m343 251-15 26 21 34 7-39m23-20 15 26-23 32-2-36"
          fill="#251b28" stroke-opacity=".42"/>
        <path d="m326 379 18-2m27 0 15-2m-59 50 16 1m26 0 18-3"
          fill="none" stroke="#d0a6aa" stroke-opacity=".24"/>
        <path d="m274 445 11 4-2 22-4 10q-3 5-6 1l-4-12Z"
          fill="url(#entrance-asset-face)"/>
        <path d="m464 418 13-7 14 24-12 10Z" fill="url(#entrance-asset-face)"/>
        <path d="m459 415 15-9 6 10-15 10Z" fill="#2c202d"/>
        <path d="M333 198c-7-15-3-32 9-41 12-13 33-12 45 1l6 23 7 11
          -7 5-2 18q-5 13-19 17l-21-4q-18-8-18-30Z"
          fill="url(#entrance-asset-face)"/>
        <path d="M332 207c-10-16-11-36-1-48 7-13 22-18 34-15 23-1 36 15 31 33
          l-13 2-5-13c-12 11-23 10-36 21l-4 21Z" fill="#14111b"/>
        <path d="M335 164q17-21 39-11m13 30 5 9-6 6m-44 13q-2-15 7-17"
          fill="none" stroke="#cba4a5" stroke-opacity=".35"/>
        <path d="M393 198q-1 18-12 24" fill="none" stroke="#edc0ad" stroke-opacity=".65"/>
      </g>
      <g class="entrance-person-two">
        <path d="m615 644 32 1-5 73-8 74-22-1-1-75Z" fill="#201823"/>
        <path d="m659 645 29-4-2 77 6 75-23-1-10-73Z" fill="#17131f"/>
        <path d="m613 785 22 1 5 20 13 8q4 6-5 7l-41-1-1-17Z" fill="#0c0a14"/>
        <path d="m670 786 22-2 8 19 19 10q5 7-4 8h-47l-1-18Z" fill="#0c0a14"/>
        <path d="M621 184c-3-21 10-37 29-39 23-3 40 17 41 39
          l-1 39c-4 21 5 43 13 64-20 18-57 18-83-1 9-24 3-43-3-62Z"
          fill="#14101d"/>
        <path d="m640 225-4 30 15 17 18-15-8-31Z" fill="url(#entrance-asset-face-two)"/>
        <path d="M637 252c-16 1-29 9-35 26l-15 59-12 27-36 48 16 15
          43-49 19-38 6 73-23 112-11 123q51 21 119-1l-14-122-23-114 5-69
          14 51 12 52 17-5-5-66-15-72q-4-24-31-31l-19 20Z"
          fill="url(#entrance-asset-dress)"/>
        <path d="M637 253q12 23 30 1m-39 39q16 12 32-1m-37 119q20 9 46 0"
          fill="none" stroke="#c49fa9" stroke-opacity=".44"/>
        <path d="M625 436c-4 64-14 125-12 194m45-193 3 197m15-202 18 197"
          fill="none" stroke="#b58a9f" stroke-opacity=".2"/>
        <path d="M593 641q51 21 113-2" fill="none" stroke="#d3a6b3" stroke-opacity=".46"/>
        <path d="m539 410 13 8-24 30-12-10Z" fill="url(#entrance-asset-face-two)"/>
        <path d="m537 411 13 13 7-9-14-13Z" fill="#302032"/>
        <path d="m703 439 16-3 2 26-5 16q-4 4-7-1l-6-15Z"
          fill="url(#entrance-asset-face-two)"/>
        <path d="M645 161c-13 6-16 17-18 31l-9 9 6 5 1 13q6 16 20 19
          l19-11q13-18 10-36c-2-18-13-31-29-30Z" fill="url(#entrance-asset-face-two)"/>
        <path d="M644 152c25-13 46 12 43 38-2 20-4 35 4 54l8 32
          -21-9c-12-24-14-51-15-73l-8-20c-11 6-16 16-26 20-2-21 3-35 15-42Z"
          fill="#18111e"/>
        <path d="M650 156q24 1 26 28c-2 23 2 49 12 73"
          fill="none" stroke="#d5a9ad" stroke-opacity=".4"/>
        <path d="m626 190-8 11 7 5q-2 17 12 27" fill="none"
          stroke="#edc0ad" stroke-opacity=".7"/>
        <path d="M678 281q6 31 3 57" fill="none" stroke="#72566e" stroke-opacity=".4"/>
      </g>
    </g>
  </defs>
  <g class="entrance-liquid-fallback" fill="none" stroke="url(#entrance-asset-liquid)">
    <path d="M500 765C398 669 126 484 143 299c11-145 195-165 357-17
      162-148 346-128 357 17 17 185-255 370-357 466Z" stroke-width="13"/>
    <path d="M500 756C408 650 149 481 159 313c8-123 187-152 341-21
      154-131 333-102 341 21 10 168-249 337-341 443Z" stroke-width="1.5"/>
  </g>
  <g class="entrance-waterlight" fill="none" stroke="url(#entrance-asset-liquid)">
    <ellipse cx="500" cy="823" rx="277" ry="12" stroke-width="1.2"/>
    <path d="M214 839q286 20 572 0M286 854q214 17 428 0M359 874q141 9 282 0"
      stroke-width="1" opacity=".5"/>
    <path d="M301 817h77m245 2h82m-256 29h106" stroke-width="2" opacity=".5"/>
  </g>
  <g class="entrance-reflection" mask="url(#entrance-asset-reflection-mask)"
    filter="url(#entrance-asset-water-soft)">
    <use href="#entrance-asset-figures" transform="translate(0 1644) scale(1 -1)"/>
  </g>
  <g class="entrance-camera">
    <g class="entrance-figures" mask="url(#entrance-asset-reveal-mask)">
      <use href="#entrance-asset-figures"/>
    </g>
    <g class="entrance-hands">
      <ellipse class="entrance-hand-halo" cx="500" cy="448" rx="127" ry="93"
        fill="url(#entrance-asset-hand-light)"/>
      <g mask="url(#entrance-asset-wrist-mask)">
        <path d="m443 393 11-6 30 43-12 12Z" fill="url(#entrance-asset-hands)"/>
        <path d="m557 393-11-6-30 43 12 12Z" fill="url(#entrance-asset-hands)"/>
        <path d="m446 396 30 38m77-38-29 38" fill="none" stroke="#edc7b6"
          stroke-width="1" opacity=".6"/>
      </g>
      <path d="M473 430c7 1 14 7 18 12l11-1c6 0 10 4 8 8-2 4-8 4-14 2
        l8 10c4 5 2 10-3 10-4 0-10-6-13-10l-8-10-12-12Z"
        fill="url(#entrance-asset-hands)" stroke="#e5baa6" stroke-width="1.2"/>
      <path d="m526 430 7 9-13 10-7 11c-3 5-8 10-12 10-5 0-6-5-3-8l8-9
        c-6 4-11 6-14 2-3-4 1-7 6-10l12-5 7-7Z"
        fill="url(#entrance-asset-hands)" stroke="#e5baa6" stroke-width="1.2"/>
      <path d="m489 444 7 7m-2 8 7 6m1-15 6-5m-7 15 8-9m-1 12 7-9"
        fill="none" stroke="#8d5e68" stroke-width="1.5" stroke-linecap="round"/>
      <path d="m478 433 7 5m37-4-7 5" fill="none" stroke="#f2d2ba"
        stroke-width="1.5" stroke-linecap="round" opacity=".8"/>
    </g>
  </g>
</svg>
<div class="entrance-fade-light"></div>`;

let sceneNumber = 0;

export function makeEntranceScene() {
  const scene = document.createElement("div");
  scene.className = "entrance-scene";
  scene.setAttribute("aria-hidden", "true");
  const prefix = "entrance-scene-" + ++sceneNumber;
  scene.innerHTML = sceneMarkup.replaceAll("entrance-asset", prefix);
  return scene;
}
