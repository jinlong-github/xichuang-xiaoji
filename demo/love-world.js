import { worldArt } from "./love-world-art.js";

export function worldMode(now = Date.now()) {
  const hour = new Date(now + 8 * 3600000).getUTCHours();
  return hour >= 6 && hour < 18 ? "day" : "night";
}

let worldInstances = 0;

export function paintWorldDecor(host, equipped = []) {
  const selected = new Set(equipped);
  for (const item of host?.querySelectorAll("[data-world-decor]") || []) {
    item.toggleAttribute("hidden", !selected.has(item.dataset.worldDecor));
  }
}

export function mountLoveWorld(host) {
  if (!host || host.dataset.mounted === "true") return;
  const artwork = host.querySelector(".world-art");
  const light = host.querySelector(".world-light");
  if (!artwork || !light) return;
  host.dataset.mounted = "true";
  const prefix = "scene-" + ++worldInstances + "-";
  artwork.innerHTML = worldArt.replace(/(id="|url\(#)(world-[\w-]+)/g,
    (_, start, id) => start + prefix + id);
  const apply = mode => {
    host.dataset.worldMode = mode;
    light.setAttribute("aria-pressed", String(mode === "night"));
  };
  apply(worldMode());
  light.addEventListener("click", () => {
    apply(host.dataset.worldMode === "night" ? "day" : "night");
  });
}
