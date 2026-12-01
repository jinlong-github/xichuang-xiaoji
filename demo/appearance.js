import { watchLanguage } from "./localize.js";

const languages = [["zh-CN", "中文"], ["en", "English"]];
const themes = [["rose", "玫瑰粉", "#fff3f7"], ["ocean", "海盐蓝", "#eff6ff"],
  ["sage", "鼠尾草绿", "#eff7f1"], ["lavender", "薰衣草紫", "#f6f1ff"]];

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
  const group = document.querySelector("[data-appearance]");
  if (!group) return;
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
