import { decorLayers } from "./decor-art.js";

// Original photo-based scene extracted from the approved generated design.
// Small illustrated overlays remain independently selectable and reflect saved choices.
const photoPlacements = {
  flowers: "translate(74 -53) scale(.8)",
  frame: "translate(75 -52) scale(.65)",
  cushion: "translate(149 -17) scale(.65)",
  garland: "translate(0 -20)",
  musicbox: "translate(-250 -19) scale(.65)",
  moon: "translate(135 -32) scale(.75)"
};

export const worldArt = `<svg viewBox="0 0 640 324" xmlns="http://www.w3.org/2000/svg"
  focusable="false">
  <defs>
    <radialGradient id="world-lamp-glow">
      <stop stop-color="#ffe2a0" stop-opacity=".9"/>
      <stop offset="1" stop-color="#ffd09b" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <image href="assets/room-photo.webp" width="640" height="324"
    preserveAspectRatio="xMidYMid slice"/>
  <rect class="world-room-shade" width="640" height="324" fill="#24203c" opacity="0"/>
  <g class="world-lamp-halo" opacity=".12">
    <circle cx="44" cy="122" r="93" fill="url(#world-lamp-glow)"/>
    <circle cx="480" cy="260" r="83" fill="url(#world-lamp-glow)"/>
  </g>
  ${decorLayers(photoPlacements)}
</svg>`;
