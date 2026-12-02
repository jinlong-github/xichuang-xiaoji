const sceneMarkup = `
<svg class="entrance-art" viewBox="0 0 900 820" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="entrance-asset-ring" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#fff9ef"/><stop offset=".42" stop-color="#f194bd"/>
      <stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#d787bc"/>
    </linearGradient>
    <linearGradient id="entrance-asset-trail">
      <stop stop-color="#ffb4d2" stop-opacity="0"/>
      <stop offset=".7" stop-color="#ffc7df" stop-opacity=".8"/>
      <stop offset="1" stop-color="#fff9f4"/>
    </linearGradient>
    <linearGradient id="entrance-asset-heart" x1="0" y1="0" x2=".8" y2="1">
      <stop stop-color="#fff0f4"/><stop offset=".45" stop-color="#ef8fba"/>
      <stop offset="1" stop-color="#c55991"/>
    </linearGradient>
    <radialGradient id="entrance-asset-halo">
      <stop stop-color="#fff" stop-opacity=".95"/>
      <stop offset=".52" stop-color="#ffe4ef" stop-opacity=".6"/>
      <stop offset="1" stop-color="#f3bbd7" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="entrance-asset-ground">
      <stop stop-color="#fff8ef" stop-opacity=".9"/>
      <stop offset="1" stop-color="#f7c4d8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="entrance-asset-skin" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#ffe6d1"/><stop offset="1" stop-color="#eec1ad"/>
    </linearGradient>
    <linearGradient id="entrance-asset-hair" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#65505c"/><stop offset="1" stop-color="#342d3b"/>
    </linearGradient>
    <linearGradient id="entrance-asset-sage" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#e6ebdc"/><stop offset="1" stop-color="#aabdab"/>
    </linearGradient>
    <linearGradient id="entrance-asset-lilac" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#f2dce9"/><stop offset="1" stop-color="#bda7cc"/>
    </linearGradient>
    <linearGradient id="entrance-asset-denim" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#778094"/><stop offset="1" stop-color="#535d75"/>
    </linearGradient>
    <filter id="entrance-asset-glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="9"/>
    </filter>
    <symbol id="entrance-asset-spark" viewBox="0 0 24 24">
      <path d="M12 0 14.4 9.6 24 12l-9.6 2.4L12 24l-2.4-9.6L0 12l9.6-2.4Z"/>
    </symbol>
    <symbol id="entrance-asset-comet" viewBox="0 0 420 100">
      <path d="M7 48h338" stroke="url(#entrance-asset-trail)" stroke-width="20"
        stroke-linecap="round" filter="url(#entrance-asset-glow)"/>
      <path d="M9 48h340" stroke="url(#entrance-asset-trail)" stroke-width="4"
        stroke-linecap="round"/>
      <path d="M112 31h186M184 65h115" stroke="url(#entrance-asset-trail)"
        stroke-width="2" stroke-linecap="round"/>
      <path d="M368 79c-13-11-43-32-43-51 0-22 28-30 43-10
        15-20 43-12 43 10 0 19-30 40-43 51Z" fill="url(#entrance-asset-heart)"
        stroke="#fff2f4" stroke-width="1.5"/>
      <path d="M336 28c0-10 11-16 20-10" fill="none" stroke="#fff" stroke-width="3"
        stroke-linecap="round" opacity=".8"/>
      <use href="#entrance-asset-spark" x="310" y="16" width="11" height="11" fill="#fff"/>
    </symbol>
  </defs>
  <g class="entrance-stars" fill="#fffaf5">
    <use href="#entrance-asset-spark" x="154" y="226" width="19" height="19"/>
    <use href="#entrance-asset-spark" x="708" y="211" width="15" height="15"/>
    <use href="#entrance-asset-spark" x="180" y="511" width="13" height="13"/>
    <use href="#entrance-asset-spark" x="733" y="473" width="20" height="20"/>
    <use href="#entrance-asset-spark" x="381" y="138" width="10" height="10"/>
    <circle cx="275" cy="153" r="2.5"/><circle cx="654" cy="138" r="2"/>
    <circle cx="763" cy="331" r="2.5"/><circle cx="135" cy="399" r="2"/>
    <circle cx="220" cy="632" r="3"/><circle cx="706" cy="622" r="2"/>
    <circle cx="309" cy="685" r="2"/><circle cx="608" cy="726" r="2.5"/>
  </g>
  <g class="entrance-ground">
    <ellipse cx="450" cy="704" rx="340" ry="94" fill="url(#entrance-asset-ground)"/>
    <ellipse cx="450" cy="704" rx="208" ry="26" fill="none" stroke="#fff7f4"
      stroke-width="1.5" opacity=".6"/>
  </g>
  <g class="entrance-portal">
    <ellipse cx="450" cy="419" rx="330" ry="322" fill="url(#entrance-asset-halo)"/>
    <path class="entrance-portal-glow" d="M450 629C400 594 209 463 209 326
      209 201 351 170 450 272 549 170 691 201 691 326 691 463 500 594 450 629Z"
      fill="none" stroke="#f2a1c7" stroke-width="24" filter="url(#entrance-asset-glow)"/>
    <path d="M450 629C400 594 209 463 209 326
      209 201 351 170 450 272 549 170 691 201 691 326 691 463 500 594 450 629Z"
      fill="#fff5f7" fill-opacity=".15" stroke="url(#entrance-asset-ring)" stroke-width="5"/>
    <path class="entrance-portal-trace" pathLength="1" d="M450 629
      C400 594 209 463 209 326 209 201 351 170 450 272
      549 170 691 201 691 326 691 463 500 594 450 629Z"
      fill="none" stroke="#fffdf8" stroke-width="2"/>
    <g fill="#fffdf8">
      <use href="#entrance-asset-spark" x="209" y="343" width="27" height="27"/>
      <use href="#entrance-asset-spark" x="664" y="309" width="19" height="19"/>
      <use href="#entrance-asset-spark" x="552" y="223" width="21" height="21"/>
      <use href="#entrance-asset-spark" x="357" y="553" width="13" height="13"/>
    </g>
  </g>
  <g class="entrance-couple-shadow">
    <ellipse cx="450" cy="699" rx="125" ry="13" fill="#9a6d8a" opacity=".12"/>
  </g>
  <g class="entrance-couple">
    <g class="entrance-walk">
      <g class="entrance-leg entrance-leg-one">
        <path d="m334 518 34 3-7 80-4 71-27 1-1-75Z" fill="url(#entrance-asset-denim)"/>
        <path d="m343 535-4 64 1 63" fill="none" stroke="#929aaa" stroke-width="2"/>
        <path d="m331 663 26-1 3 14c9 5 15 7 15 14-12 5-33 3-48 2l-1-12Z"
          fill="#faf5ef" stroke="#d6cbd0" stroke-width="1.5"/>
        <path d="m327 688 47 1m-35-12 13-1" stroke="#b8b0bb" stroke-width="2"/>
      </g>
      <g class="entrance-leg entrance-leg-two">
        <path d="m365 521 37-3-2 81 1 73-28 1-7-73Z" fill="url(#entrance-asset-denim)"/>
        <path d="m388 539 1 59 2 64" fill="none" stroke="#929aaa" stroke-width="2"/>
        <path d="m374 663 25-1 4 14c11 2 22 6 23 13-12 7-36 5-53 3l-2-13Z"
          fill="#faf5ef" stroke="#d6cbd0" stroke-width="1.5"/>
        <path d="m373 688 51 1m-38-13 13 1" stroke="#b8b0bb" stroke-width="2"/>
      </g>
      <g class="entrance-leg entrance-leg-three">
        <path d="m507 516 32 4-3 80-5 74-28-1 1-75Z" fill="#eee0d6"/>
        <path d="m518 534-3 67-3 64" fill="none" stroke="#d5c1ba" stroke-width="2"/>
        <path d="m504 663 27 1 2 14c8 4 15 6 16 12-11 6-33 5-48 1l-1-12Z"
          fill="#fff7f0" stroke="#d6c0c5" stroke-width="1.5"/>
        <path d="m502 688 46 1m-33-13 13 1" stroke="#d4a9ba" stroke-width="2"/>
      </g>
      <g class="entrance-leg entrance-leg-four">
        <path d="m536 520 34-4 4 82-3 76-28-1-3-73Z" fill="#f4e6dc"/>
        <path d="m558 533 4 66-2 65" fill="none" stroke="#dbc7c0" stroke-width="2"/>
        <path d="m544 664 26-1 4 14c12 2 20 6 21 13-12 6-36 5-52 1l-1-12Z"
          fill="#fff7f0" stroke="#d6c0c5" stroke-width="1.5"/>
        <path d="m544 688 49 1m-37-13 13 1" stroke="#d4a9ba" stroke-width="2"/>
      </g>
      <path d="M493 346c-13 30-9 55-18 82 16 25 83 28 114 7
        -13-22-3-57-14-86Z" fill="url(#entrance-asset-hair)"/>
      <path d="m350 381-1 29 17 15 16-16-4-28Z" fill="url(#entrance-asset-skin)"/>
      <path d="m520 383-2 26 15 15 16-16-6-27Z" fill="url(#entrance-asset-skin)"/>
      <path d="M338 407q26-12 52 0l12 113q-37 13-71 0Z" fill="#fff8e9"/>
      <path d="M336 406q-15 5-19 23l-12 47 17 9 16-37-7 80 25 3-1-114Z"
        fill="url(#entrance-asset-sage)" stroke="#a4b5a5" stroke-width="1.5"/>
      <path d="m386 406 15 4 25 49-15 14-18-30 10 85-24 3 1-114Z"
        fill="url(#entrance-asset-sage)" stroke="#a4b5a5" stroke-width="1.5"/>
      <path d="m347 410-10 14 17 10m34-24 10 15-18 9" fill="none"
        stroke="#91a895" stroke-width="2" stroke-linejoin="round"/>
      <path d="M361 416q5 7 11 0m-30 37 10 1m31-1 11-1" fill="none"
        stroke="#cfc6b8" stroke-width="2" stroke-linecap="round"/>
      <path d="m308 474 15 7 5 30c7 11 4 22-2 23-6 1-7-7-8-12l-6-8Z"
        fill="url(#entrance-asset-skin)"/>
      <path d="m411 464 14-8 16 24 13 7-7 14-20-11Z" fill="url(#entrance-asset-skin)"/>
      <path d="m304 473 20 8 4-10-20-7Z" fill="#c5d1be"/>
      <path d="m410 472 18-14-6-9-18 13Z" fill="#c5d1be"/>
      <path d="M514 405q18 12 36 0l17 9 11 59-19 5-5-28 18 77
        q-34 14-70 0l9-79-18 26-17-13 24-45Z" fill="url(#entrance-asset-lilac)"
        stroke="#b69bbd" stroke-width="1.5"/>
      <path d="M514 405q18 28 37 0m-15 15-2 101m-27-31 11 3m32 0 12-3"
        fill="none" stroke="#a78cae" stroke-width="1.8" stroke-linecap="round"/>
      <path d="m503 520 67 0 2 8q-34 13-70 0Z" fill="#c9b3ce"/>
      <circle cx="533" cy="443" r="2" fill="#fbf2ec"/>
      <circle cx="533" cy="469" r="2" fill="#fbf2ec"/>
      <circle cx="533" cy="495" r="2" fill="#fbf2ec"/>
      <path d="m477 459 16 11-23 24-18 7-8-13 14-9Z" fill="url(#entrance-asset-skin)"/>
      <path d="m477 455 19 13-6 9-19-13Z" fill="#d5bddb"/>
      <path d="m560 473 17-4 5 40-4 18c-5 8-10 5-10 0l1-15Z"
        fill="url(#entrance-asset-skin)"/>
      <path d="m558 470 20-3 2 11-21 3Z" fill="#d5bddb"/>
      <ellipse cx="327" cy="350" rx="8" ry="12" fill="#efc4b1"/>
      <ellipse cx="405" cy="350" rx="8" ry="12" fill="#efc4b1"/>
      <path d="M328 333q0-40 38-40 40 0 40 40l-3 27q-4 35-37 37-34-2-37-37Z"
        fill="url(#entrance-asset-skin)"/>
      <path d="M326 351c-14-24-10-45 8-56 9-18 35-20 48-9
        25-3 40 25 30 47l-8 18-4-25c-17 0-29-8-42-16-4 14-16 23-29 24Z"
        fill="url(#entrance-asset-hair)"/>
      <path d="M335 311q12-19 35-15m-11 7q19 17 37 17" fill="none"
        stroke="#8c6b76" stroke-width="3" stroke-linecap="round" opacity=".55"/>
      <path d="m339 346 12-2m29 0 11 3" stroke="#5e4651" stroke-width="2.5"
        stroke-linecap="round"/>
      <ellipse cx="347" cy="355" rx="2.2" ry="3" fill="#4a3543"/>
      <ellipse cx="383" cy="355" rx="2.2" ry="3" fill="#4a3543"/>
      <path d="m364 357-2 9 5 1m-12 10q11 8 22-1" fill="none"
        stroke="#bc8c80" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="340" cy="369" rx="7" ry="3.5" fill="#e7a8ab" opacity=".55"/>
      <ellipse cx="391" cy="369" rx="7" ry="3.5" fill="#e7a8ab" opacity=".55"/>
      <path d="M494 334q-4-42 38-44 42 1 41 44l-4 30q-7 33-37 32-32-2-36-33Z"
        fill="url(#entrance-asset-skin)"/>
      <path d="M493 364c-17-17-16-44-4-62 12-22 45-27 65-14
        32 4 35 37 24 67l-9 21-3-42c-12-5-22-14-28-25-10 15-28 24-41 26Z"
        fill="url(#entrance-asset-hair)"/>
      <path d="M492 344c-5 31-1 51-9 77m87-74c9 21 2 49 12 73"
        fill="none" stroke="#79606d" stroke-width="4" stroke-linecap="round"/>
      <path d="M504 309q11-13 26-13m18 13q6 11 17 17" fill="none"
        stroke="#8e717d" stroke-width="3" stroke-linecap="round" opacity=".6"/>
      <path d="m507 346 11-2m27 1 10 3" stroke="#70505d" stroke-width="2"
        stroke-linecap="round"/>
      <path d="m507 355 3-2m44 3 3-2" stroke="#674451" stroke-width="2"/>
      <ellipse cx="513" cy="356" rx="2.3" ry="3" fill="#4a3543"/>
      <ellipse cx="549" cy="356" rx="2.3" ry="3" fill="#4a3543"/>
      <path d="m531 357-2 9 4 1m-10 10q10 8 20-1" fill="none"
        stroke="#bd8a80" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="507" cy="370" rx="7.5" ry="4" fill="#e4a0aa" opacity=".65"/>
      <ellipse cx="555" cy="370" rx="7.5" ry="4" fill="#e4a0aa" opacity=".65"/>
      <path d="m565 335 6 7-7 4" fill="#edc0ca"/>
      <g class="entrance-joined-hands">
        <path d="M438 483q5-4 10 3l4 3 6-3q8 0 9 6l-3 9-9 5-13-8-7-7Z"
          fill="#f5d1bd" stroke="#d5a99c" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="m447 488 6 8m-2-10 7 8m-1-8 6 7" fill="none" stroke="#d5a99c"
          stroke-width="1.3" stroke-linecap="round"/>
      </g>
    </g>
  </g>
  <g class="entrance-floating-heart" fill="url(#entrance-asset-heart)">
    <path d="M450 456c-5-5-18-14-18-22 0-9 12-13 18-4 7-9 19-5 19 4 0 8-13 17-19 22Z"/>
    <path d="m423 425-5-4m63 10 5-3m-34-21 1-6" fill="none" stroke="#fff9f4"
      stroke-width="2" stroke-linecap="round"/>
  </g>
</svg>
<svg class="entrance-comet entrance-comet-one" viewBox="0 0 420 100"
  aria-hidden="true" focusable="false"><use href="#entrance-asset-comet"/></svg>
<svg class="entrance-comet entrance-comet-two" viewBox="0 0 420 100"
  aria-hidden="true" focusable="false"><use href="#entrance-asset-comet"/></svg>
<svg class="entrance-comet entrance-comet-three" viewBox="0 0 420 100"
  aria-hidden="true" focusable="false"><use href="#entrance-asset-comet"/></svg>
<div class="entrance-flare"></div>`;

let sceneNumber = 0;

export function makeEntranceScene() {
  const scene = document.createElement("div");
  scene.className = "entrance-scene";
  scene.setAttribute("aria-hidden", "true");
  const prefix = "entrance-scene-" + ++sceneNumber;
  scene.innerHTML = sceneMarkup.replaceAll("entrance-asset", prefix);
  return scene;
}
