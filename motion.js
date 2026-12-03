function watchHeroMotion() {
  const hero = document.querySelector(".hero");
  if (!hero) return;
  let visible = true;
  const apply = () => {
    const root = document.documentElement;
    hero.dataset.live = String(visible && !document.hidden && root.dataset.motion === "on" &&
      root.dataset.introActive !== "true");
  };
  if (typeof IntersectionObserver === "function") {
    const observer = new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      apply();
    });
    observer.observe(hero);
  }
  document.addEventListener("visibilitychange", apply);
  window.addEventListener("journal:motion", apply);
  window.addEventListener("journal:entrance", apply);
  apply();
}

export function mountMotion() {
  const button = document.querySelector("#motion-toggle");
  const system = matchMedia("(prefers-reduced-motion: reduce)");
  let preference;
  try { preference = localStorage.getItem("xichuang-motion"); } catch { /* Use system settings. */ }
  let enabled = preference !== "off" && !system.matches;
  const apply = () => {
    document.documentElement.dataset.motion = enabled ? "on" : "off";
    button.setAttribute("aria-pressed", String(enabled));
    button.textContent = enabled ? "动态已开启" : "动态已暂停";
    window.dispatchEvent(new Event("journal:motion"));
  };
  button.addEventListener("click", () => {
    if (system.matches) {
      button.textContent = "已遵循系统减弱动态设置";
      return;
    }
    enabled = !enabled;
    try { localStorage.setItem("xichuang-motion", enabled ? "on" : "off"); }
    catch { /* Keep local. */ }
    apply();
  });
  system.addEventListener("change", () => { enabled = false; apply(); });
  apply();
  watchHeroMotion();
}
