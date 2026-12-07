import { albumYears, filterAlbum, photoCount } from "./gallery-model.js";
import { lifeLabel, lifeNode, lifePhrase } from "./life-ui.js";

function option(value, cn, en) {
  const node = lifeLabel("option", "", cn, en);
  node.value = value;
  return node;
}

function filterField(cn, en, control) {
  const label = lifeNode("label");
  const caption = lifeNode("span", "", cn);
  caption.dataset.englishText = en;
  label.append(caption, control);
  return label;
}

function sourceOptions() {
  return [option("all", "全部照片", "All photos"),
    option("personal", "我们的记录", "Our memories"), option("sample", "示例", "Samples")];
}

export function mountAlbumFilter(root, draw) {
  const host = lifeNode("div", "album-filter");
  const search = lifeNode("input");
  search.type = "search";
  search.dataset.albumSearch = "";
  search.maxLength = 120;
  const year = lifeNode("select");
  year.dataset.albumYear = "";
  const source = lifeNode("select");
  source.dataset.albumSource = "";
  source.append(...sourceOptions());
  const count = lifeNode("p", "album-count", null, true);
  count.dataset.albumCount = "";
  count.setAttribute("role", "status");
  host.append(filterField("查找回忆", "Find memories", search),
    filterField("年份", "Year", year), filterField("来源", "Source", source), count);
  root.before(host);
  let entries = [];
  const change = () => draw(true);
  search.addEventListener("input", change);
  year.addEventListener("change", change);
  source.addEventListener("change", change);
  return {
    set(notes) {
      entries = notes;
      const selected = year.value;
      const years = albumYears(notes);
      year.replaceChildren(option("", "全部年份", "All years"),
        ...years.map(value => option(value, value, value)));
      year.value = years.includes(selected) ? selected : "";
    },
    visible() {
      const matches = filterAlbum(entries, { query: search.value, year: year.value,
        source: source.value });
      const photos = matches.reduce((sum, note) => sum + photoCount(note), 0);
      count.textContent = lifePhrase(matches.length + " 段回忆 · " + photos + " 张照片",
        matches.length + " memories · " + photos + " photos");
      return matches;
    },
    language() {
      const selected = source.value;
      this.set(entries);
      source.replaceChildren(...sourceOptions());
      source.value = selected;
    }
  };
}
