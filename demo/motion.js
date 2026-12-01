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
}
