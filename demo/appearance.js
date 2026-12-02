import { watchLanguage } from "./localize.js";

const languages = [["zh-CN", "中文"], ["en", "English"]];
const themes = [["rose", "玫瑰粉", "#fff3f7"], ["ocean", "海盐蓝", "#eff6ff"],
  ["sage", "鼠尾草绿", "#eff7f1"], ["lavender", "薰衣草紫", "#f6f1ff"]];

function settingsMenu(host) {
  const details = document.createElement("details");
  details.className = "display-settings";
  details.innerHTML = `
    <summary class="display-trigger" aria-label="显示设置" title="主题与语言">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor">
        <path d="M4 7h6m4 0h6M4 17h10m4 0h2"></path>
        <circle cx="12" cy="7" r="2"></circle><circle cx="16" cy="17" r="2"></circle>
      </svg><span>显示</span>
    </summary>
    <div class="display-panel">
      <div class="display-heading"><strong>显示设置</strong>
        <p>让时光集更像你喜欢的样子。</p></div>
      <div class="display-fields" role="group" aria-label="主题与语言"></div>
      <p class="display-saved">自动保存到此浏览器</p>
    </div>`;
  host.append(details);
  document.addEventListener("click", event => {
    if (details.open && !details.contains(event.target)) details.open = false;
  });
  details.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !details.open) return;
    event.preventDefault();
    details.open = false;
    details.querySelector("summary").focus();
  });
  window.addEventListener("hashchange", () => { details.open = false; });
  return details.querySelector(".display-fields");
}

function preference(key, choices) {
  let value;
  try { value = localStorage.getItem("xichuang-" + key); } catch { /* Private browsing. */ }
  return choices.find(choice => choice[0] === value)?.[0] ?? choices[0][0];
}

function picker(group, key, title, choices, apply) {
  const label = document.createElement("label");
  label.textContent = title;
  const select = document.createElement("select");
  select.name = key;
  for (const [id, text] of choices) select.add(new Option(text, id));
  select.value = preference(key, choices);
  select.addEventListener("change", () => {
    apply(select.value);
    try { localStorage.setItem("xichuang-" + key, select.value); } catch { /* Session only. */ }
  });
  label.append(select);
  group.append(label);
  apply(select.value);
}

export function mountAppearance() {
  const host = document.querySelector("[data-appearance]");
  if (!host || host.dataset.mounted) return;
  host.dataset.mounted = "true";
  const group = settingsMenu(host);
  const refresh = watchLanguage();
  picker(group, "theme", "主题", themes, value => {
    document.documentElement.dataset.theme = value;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = themes.find(theme => theme[0] === value)[2];
  });
  picker(group, "language", "语言", languages, value => {
    document.documentElement.lang = value;
    refresh();
    window.dispatchEvent(new Event("journal:language"));
  });
}
