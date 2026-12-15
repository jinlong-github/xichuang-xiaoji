import { watchLanguage } from "./localize.js";

const languages = [["zh-CN", "中文"], ["en", "English"]];
const themes = [["rose", "蜜桃粉", "#fff6f9"], ["ocean", "海盐蓝", "#f5f9ff"],
  ["sage", "鼠尾草绿", "#f6faf4"], ["lavender", "薰衣草紫", "#faf6ff"]];

function fitDisplayPanel(details) {
  const panel = details.querySelector(".display-panel");
  const compact = matchMedia("(max-width: 38rem)");
  const viewport = window.visualViewport;
  let frame = 0;
  const fit = () => {
    if (!details.open) return;
    if (!compact.matches) {
      delete panel.dataset.sheet;
      return;
    }
    const anchor = details.closest(".header-actions") || details;
    const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const height = viewport?.height ?? innerHeight;
    const offset = viewport?.offsetTop ?? 0;
    const gap = Math.max(8, rootSize * .6);
    const room = Math.floor(offset + height - anchor.getBoundingClientRect().bottom - gap - 8);
    panel.style.setProperty("--display-room", Math.max(0, room) + "px");
    panel.style.setProperty("--display-height", height + "px");
    panel.style.setProperty("--display-offset", offset + "px");
    panel.dataset.sheet = String(room < Math.max(128, rootSize * 5));
  };
  const schedule = () => {
    if (!details.open || frame) return;
    frame = requestAnimationFrame(() => { frame = 0; fit(); });
  };
  details.addEventListener("toggle", schedule);
  window.addEventListener("resize", schedule);
  window.addEventListener("scroll", schedule, { passive: true });
  viewport?.addEventListener("resize", schedule);
  viewport?.addEventListener("scroll", schedule);
}

function settingsMenu(host) {
  const details = document.createElement("details");
  details.className = "display-settings";
  details.innerHTML = `
    <summary class="display-trigger" aria-label="显示设置" title="主题与语言">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor">
        <path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7
          1.5 1.5 0 0 1 1-2.8h2a4 4 0 0 0 4-4C21 6 17 3 12 3Z"/>
        <circle cx="7" cy="10" r=".7"/><circle cx="11" cy="7" r=".7"/>
        <circle cx="16" cy="8" r=".7"/>
      </svg><span>装扮</span>
    </summary>
    <div class="display-panel">
      <div class="display-heading"><strong>显示设置</strong>
        <p>让时光集更像你喜欢的样子。</p></div>
      <button class="text-button display-sheet-close" type="button"
        data-english-text="Close settings">关闭设置</button>
      <div class="display-fields" role="group" aria-label="主题与语言"></div>
      <p class="display-saved">自动保存到此浏览器</p>
    </div>`;
  host.append(details);
  fitDisplayPanel(details);
  const close = () => {
    details.open = false;
    details.querySelector("summary").focus();
  };
  details.querySelector(".display-sheet-close").addEventListener("click", close);
  document.addEventListener("click", event => {
    if (details.open && !details.contains(event.target)) details.open = false;
  });
  details.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !details.open) return;
    event.preventDefault();
    close();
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

function mountHeartPreference(group) {
  const label = document.createElement("label");
  label.className = "heart-preference";
  const caption = document.createElement("span");
  caption.textContent = "满屏爱心背景";
  caption.dataset.englishText = "Full-page hearts";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.name = "hearts";
  input.checked = preference("hearts", [["on"], ["off"]]) === "on";
  const apply = () => {
    document.documentElement.dataset.hearts = input.checked ? "on" : "off";
  };
  input.addEventListener("change", () => {
    apply();
    try { localStorage.setItem("xichuang-hearts", document.documentElement.dataset.hearts); }
    catch { /* Session only. */ }
  });
  label.append(caption, input);
  group.append(label);
  apply();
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
  mountHeartPreference(group);
  picker(group, "language", "语言", languages, value => {
    document.documentElement.lang = value;
    refresh();
    window.dispatchEvent(new Event("journal:language"));
  });
}
