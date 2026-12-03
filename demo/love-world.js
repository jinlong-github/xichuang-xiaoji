import { worldArt } from "./love-world-art.js";

export function worldMode(now = Date.now()) {
  const hour = new Date(now + 8 * 3600000).getUTCHours();
  return hour >= 6 && hour < 18 ? "day" : "night";
}

export function mountLoveWorld(host) {
  if (!host || host.dataset.mounted === "true") return;
  const artwork = host.querySelector(".world-art");
  const light = host.querySelector(".world-light");
  if (!artwork || !light) return;
  host.dataset.mounted = "true";
  artwork.innerHTML = worldArt;
  const apply = mode => {
    host.dataset.worldMode = mode;
    light.setAttribute("aria-pressed", String(mode === "night"));
  };
  apply(worldMode());
  light.addEventListener("click", () => {
    apply(host.dataset.worldMode === "night" ? "day" : "night");
  });
}
