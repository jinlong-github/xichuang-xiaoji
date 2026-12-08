import { createAlbumIndex, normalizeAlbumQuery } from "./gallery-model.js";
import { english } from "./language.js";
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

function fillYears(year, values) {
  const selected = year.value;
  year.replaceChildren(option("", "全部年份", "All years"),
    ...values.map(value => option(value, value, value)));
  year.value = values.includes(selected) ? selected : "";
}

function showCount(count, matches, photos) {
  const memories = matches.length + (matches.length === 1 ? " memory" : " memories");
  const images = photos + (photos === 1 ? " photo" : " photos");
  const text = lifePhrase(matches.length + " 段回忆 · " + photos + " 张照片",
    memories + " · " + images);
  if (count.textContent !== text) count.textContent = text;
}

function committedSearch(search, draw) {
  let value = normalizeAlbumQuery(search.value);
  let composing = false;
  function commit() {
    const next = normalizeAlbumQuery(search.value);
    if (value === next) return;
    value = next;
    draw();
  }
  search.addEventListener("compositionstart", () => { composing = true; });
  search.addEventListener("compositionend", () => {
    composing = false;
    commit();
  });
  search.addEventListener("input", event => {
    if (!composing && !event.isComposing) commit();
  });
  return () => value;
}

function bindAlbumFilter({ search, year, source, count }, draw) {
  let index = createAlbumIndex([]);
  const query = committedSearch(search, draw);
  year.addEventListener("change", draw);
  source.addEventListener("change", draw);
  return {
    set(notes) {
      index = createAlbumIndex(notes, english);
      fillYears(year, index.years);
    },
    visible() {
      const { matches, photos } = index.search({ query: query(), year: year.value,
        source: source.value });
      showCount(count, matches, photos);
      return matches;
    },
    language() {
      const selected = source.value;
      fillYears(year, index.years);
      source.replaceChildren(...sourceOptions());
      source.value = selected;
    }
  };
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
  return bindAlbumFilter({ search, year, source, count }, draw);
}
