import { decorLayers } from "./decor-art.js";

export const worldArt = `
<svg viewBox="0 0 640 500" xmlns="http://www.w3.org/2000/svg" focusable="false">
  <defs>
    <linearGradient id="world-wall" x1="0" x2="1" y1="0" y2="1">
      <stop stop-color="#f9e8dc"/><stop offset="1" stop-color="#e9c4bd"/>
    </linearGradient>
    <linearGradient id="world-sky" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#bcb3d9"/><stop offset=".55" stop-color="#e6abb8"/>
      <stop offset="1" stop-color="#ffe3ae"/>
    </linearGradient>
    <linearGradient id="world-night-sky" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#282d57"/><stop offset="1" stop-color="#b68bb3"/>
    </linearGradient>
    <linearGradient id="world-floor" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#cfa697"/><stop offset="1" stop-color="#e4bfb0"/>
    </linearGradient>
    <linearGradient id="world-sofa" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="#dfadad"/><stop offset="1" stop-color="#b77985"/>
    </linearGradient>
    <radialGradient id="world-lamp-glow">
      <stop stop-color="#fff1b1" stop-opacity=".8"/>
      <stop offset="1" stop-color="#ffd08b" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="world-window">
      <path d="M204 247V147a116 116 0 0 1 232 0v100Z"/>
    </clipPath>
    <pattern id="world-paper" width="19" height="19" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="5" r=".7" fill="#855b69" opacity=".12"/>
      <circle cx="13" cy="15" r=".5" fill="#fff" opacity=".35"/>
    </pattern>
  </defs>
  <rect width="640" height="500" rx="22" fill="url(#world-wall)"/>
  <path d="M0 357H640V500H0Z" fill="url(#world-floor)"/>
  <path d="M0 347H640V359H0Z" fill="#c99c96"/>
  <g stroke="#ac7d79" stroke-width="1.2" opacity=".24" fill="none">
    <path d="M0 404h640M0 463h640M60 359 5 500M184 359l-22 141M320 359v141
      M452 359l22 141M578 359l55 141"/>
  </g>
  <rect class="world-room-shade" width="640" height="500" fill="#382a58" opacity="0"/>
  <path d="M187 259V147a133 133 0 0 1 266 0v112Z" fill="#b88480"/>
  <path d="M193 252V147a127 127 0 0 1 254 0v105Z" fill="#fff0dc"/>
  <g clip-path="url(#world-window)">
    <rect x="201" y="27" width="240" height="224" fill="url(#world-sky)"/>
    <rect class="world-night" x="201" y="27" width="240" height="224"
      fill="url(#world-night-sky)" opacity="0"/>
    <circle class="world-sun" cx="360" cy="130" r="31" fill="#fff0c3"/>
    <g class="world-night" fill="#fff0cd" opacity="0">
      <path d="M367 89a25 25 0 1 0 16 43 24 24 0 0 1-16-43Z"/>
      <path d="m242 88 2 7 7 2-7 2-2 7-2-7-7-2 7-2ZM402 72l2 5 5 2-5 1-2 5-1-5-5-1 5-2Z"/>
      <circle cx="306" cy="64" r="2"/><circle cx="278" cy="132" r="1.7"/>
      <circle cx="394" cy="145" r="1.5"/><circle cx="332" cy="102" r="1.2"/>
    </g>
    <path d="M193 217q43-57 83-26t87-3q36-30 84-8v74H193Z" fill="#9289ad"/>
    <path d="M193 235q48-44 101-17t88-5q31-25 65-16v57H193Z" fill="#837d91"/>
    <g fill="#6f7187" stroke="#68677e" stroke-width="1">
      <path d="M217 245v-35l19-11 19 11v35M265 246v-29h23v29
        M375 246v-35l22-13 21 13v35M337 248v-26h21v26"/>
    </g>
    <g fill="#ffe9b7" opacity=".85">
      <path d="M227 217h7v9h-7ZM239 217h7v9h-7ZM272 224h8v8h-8ZM385 216h8v10h-8Z"/>
      <path d="M401 216h8v10h-8ZM344 229h7v7h-7Z"/>
    </g>
  </g>
  <path d="M320 34v213M204 150h232" stroke="#fff0dc" stroke-width="8"/>
  <path d="M184 247h272v12H184Z" fill="#fff1df" stroke="#c99690" stroke-width="1.4"/>
  <g stroke="#a66c79" stroke-width="1.3" stroke-linejoin="round">
    <path d="M166 35h52q-26 71-21 132l15 91h-50q14-89 4-223Z" fill="#e5a4ad"/>
    <path d="M422 35h52q-10 134 4 223h-50l15-91q5-61-21-132Z" fill="#e5a4ad"/>
    <path d="M180 42q20 91 1 207M459 42q-20 91-1 207" fill="none" opacity=".48"/>
    <path d="M162 166q18 6 39 0m239 0q20 6 38 0" fill="none" stroke="#fbe2cf" stroke-width="4"/>
  </g>
  <path d="M154 33h332" stroke="#97717b" stroke-width="4" stroke-linecap="round"/>
  <g transform="translate(51 65) rotate(-5 44 42)">
    <rect width="88" height="84" rx="3" fill="#b88480"/>
    <rect x="5" y="5" width="78" height="74" fill="#fff4e4"/>
    <path d="M44 56C6 35 28 17 44 35c16-18 38 0 0 21Z" fill="#dc92a1"/>
    <path d="M24 65h40" stroke="#e0b6ac" stroke-linecap="round"/>
  </g>
  <g transform="translate(40 168)">
    <rect x="0" y="0" width="104" height="8" rx="3" fill="#b5847c"/>
    <path d="M8 8v15m86-15v15" stroke="#966c6c" stroke-width="3"/>
    <rect x="8" y="-31" width="14" height="31" rx="2" fill="#c2b8d3"/>
    <rect x="24" y="-42" width="16" height="42" rx="2" fill="#d38b99"/>
    <rect x="42" y="-28" width="12" height="28" rx="2" fill="#ddbb91"/>
    <path d="M65-2v-20h28v20Z" fill="#f0d4a5" stroke="#9c7677"/>
    <path d="M72-22q6-21 14 0" fill="none" stroke="#8b9c88" stroke-width="3"/>
  </g>
  <g transform="translate(503 55)" fill="none" stroke="#ad7986" stroke-width="2">
    <circle cx="41" cy="35" r="32" fill="#f8eadc"/>
    <path d="M41 15v20l12 8"/><circle cx="41" cy="35" r="2" fill="#ad7986"/>
    <path d="M41 7v5M41 58v5M13 35h5M64 35h5"/>
  </g>
  <g class="world-lamp-halo" opacity=".3">
    <circle cx="551" cy="237" r="95" fill="url(#world-lamp-glow)"/>
  </g>
  <g stroke="#936f74" stroke-width="2" stroke-linecap="round">
    <path d="M551 238v135m-24 0h48" fill="none"/>
    <path d="m518 238 13-59h40l14 59Z" fill="#f7dba7"/>
    <path d="M518 238h67" fill="none"/>
    <path d="m533 184-8 49m20-49-3 49m18-49 3 49m6-49 9 49"
      stroke="#e4b681" opacity=".75" fill="none"/>
  </g>
  <g stroke="#83927b" stroke-width="3" stroke-linecap="round" fill="none">
    <path d="M88 356q3-59-28-92m28 85q-8-58 27-92m-27 99v-91"/>
  </g>
  <g fill="#94a88b">
    <path d="M66 284q-36 2-34-31 33 0 34 31ZM104 282q1-35 33-35-1 32-33 35Z"/>
    <path d="M88 275q-21-18-5-46 22 21 5 46ZM79 315q-34 5-41-21 28-5 41 21Z"/>
    <path d="M95 322q7-29 38-27-4 27-38 27Z"/>
  </g>
  <path d="M63 346h50l-7 36H70Z" fill="#b9847c" stroke="#936e73" stroke-width="1.5"/>
  <path d="M61 344h54v9H61Z" fill="#d9aba0"/>
  <ellipse cx="320" cy="447" rx="257" ry="45" fill="#f4dfd4"/>
  <ellipse cx="320" cy="447" rx="237" ry="36" fill="none"
    stroke="#d4a3a5" stroke-width="1.5" stroke-dasharray="5 5"/>
  <ellipse cx="321" cy="398" rx="207" ry="26" fill="#98677b" opacity=".17"/>
  <g stroke="#a16c7a" stroke-width="1.6" stroke-linejoin="round">
    <rect x="133" y="276" width="374" height="112" rx="33" fill="#c78e98"/>
    <rect x="145" y="288" width="350" height="95" rx="25" fill="#e6b9b7"/>
    <path d="M320 295v86" fill="none" stroke="#c59198"/>
    <rect x="128" y="345" width="384" height="62" rx="18" fill="url(#world-sofa)"/>
    <rect x="113" y="324" width="44" height="74" rx="19" fill="#d8a3a8"/>
    <rect x="483" y="324" width="44" height="74" rx="19" fill="#d8a3a8"/>
    <path d="M153 407v13m334-13v13" stroke="#946772" stroke-width="6"/>
  </g>
  <g transform="translate(171 298) rotate(-10 32 27)">
    <rect width="65" height="55" rx="13" fill="#f9d8c4" stroke="#b89087" stroke-width="1.5"/>
    <path d="M32 38C5 22 21 11 32 23c11-12 27-1 0 15" fill="#d78999"/>
  </g>
  <g transform="translate(414 298) rotate(12 28 27)">
    <rect width="57" height="54" rx="12" fill="#b5bec7" stroke="#8d919d" stroke-width="1.5"/>
    <path d="M10 13h38M10 26h38M10 39h38" stroke="#e7e0da" stroke-width="3" opacity=".8"/>
  </g>
  <g stroke="#72565e" stroke-width="1.8" stroke-linejoin="round">
    <path d="M251 344q-7-55 2-80 9-23 36-22 35 1 43 30l5 70Z" fill="#8d9b91"/>
    <path d="M263 247v-18h36v20q-16 12-36-2Z" fill="#e6b89c"/>
    <path d="M251 214q-1-32 32-34 30-1 35 30l-4 24q-21 18-45 0Z" fill="#e2b195"/>
    <path d="M249 218q-16-42 27-48 43-5 47 30l-4 28-12-6-3-25
      q-18 15-43 11l4 23-10-5Z" fill="#5b4650"/>
    <path d="M256 198q20-23 53-14m-47 17q22-11 36-10" stroke="#82636c" fill="none"/>
    <path d="M308 345q-3-41 4-66 10-31 42-28 29 5 34 37l8 55Z" fill="#e1a1ad"/>
    <path d="M337 253v-20h31v25Z" fill="#edbea3"/>
    <path d="M325 222q0-30 30-32 32 0 34 33l-6 22q-26 13-49-4Z" fill="#e6b59b"/>
    <path d="M320 223q-3-43 34-45 35 1 39 36 6 28-5 65-25-4-32-16
      5-30-4-52-11 10-24 10l4 18-9 10Z" fill="#76505b"/>
    <path d="M339 191q26-14 40 14m-8 7q8 24 3 49" stroke="#a5747c" fill="none"/>
    <path d="M258 267q-16 31-9 62 34 7 65-12" fill="none" stroke="#6f8078" stroke-width="7"/>
    <path d="M381 278q17 27 10 49-26 5-47-9" fill="none" stroke="#c78497" stroke-width="7"/>
    <path d="M304 319q11-8 19-3l11 1q8 4 0 10l-15 2q-7 0-15-4Z"
      fill="#e8b497" stroke="#9d6f70" stroke-width="1.2"/>
  </g>
  <path d="M228 344q89-14 182 0l-7 50H237Z" fill="#c88e99" stroke="#a06d7a" stroke-width="1.5"/>
  <path d="M245 349q78-11 150 0M255 357q65-9 130 0" stroke="#e2b1b5"
    fill="none" stroke-width="2" opacity=".75"/>
  <g class="world-heart" fill="#d66f88" stroke="#fce5dc" stroke-width="1.2">
    <path d="M321 162c-30-16-13-35 0-19 13-16 30 3 0 19Z"/>
  </g>
  <g>
    <ellipse cx="321" cy="454" rx="128" ry="18" fill="#98677b" opacity=".15"/>
    <path d="M244 419 235 464M395 419l10 45" stroke="#a67876" stroke-width="7"
      stroke-linecap="round"/>
    <ellipse cx="320" cy="416" rx="118" ry="24" fill="#c29188"/>
    <ellipse cx="320" cy="409" rx="118" ry="24" fill="#f5dcca"
      stroke="#b58a81" stroke-width="1.5"/>
    <g stroke="#a57680" stroke-width="1.6">
      <ellipse cx="287" cy="416" rx="22" ry="6" fill="#eac0bb"/>
      <path d="M273 393h27l-3 21h-21Z" fill="#fff2e3"/>
      <path d="M300 396q13-3 9 7-3 5-10 4" fill="none"/>
      <ellipse cx="286.5" cy="393" rx="13.5" ry="4" fill="#b58b76"/>
      <ellipse cx="354" cy="416" rx="22" ry="6" fill="#eac0bb"/>
      <path d="M340 393h27l-3 21h-21Z" fill="#e7b3be"/>
      <path d="M367 396q13-3 9 7-3 5-10 4" fill="none"/>
      <ellipse cx="353.5" cy="393" rx="13.5" ry="4" fill="#b58b76"/>
    </g>
    <g class="world-steam" fill="none" stroke="#fff9e7" stroke-width="2.6"
      stroke-linecap="round" opacity=".65">
      <path d="M283 385q-7-6 0-12t0-12M291 385q7-6 0-12t0-12"/>
      <path d="M351 385q-7-6 0-12t0-12M359 385q7-6 0-12t0-12"/>
    </g>
  </g>
  ${decorLayers()}
  <rect width="640" height="500" fill="url(#world-paper)" pointer-events="none"/>
</svg>`;
