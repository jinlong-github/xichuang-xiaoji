import { committedSearch } from "./search-input.js";
import { createAlbumIndex } from "./gallery-model.js";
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

function bindAlbumFilter({ search, year, source, count, reset }, draw) {
  let index = createAlbumIndex([]);
  const query = committedSearch(search, draw);
  year.addEventListener("change", draw);
  source.addEventListener("change", draw);
  reset.addEventListener("click", () => {
    search.value = year.value = "";
    source.value = "all";
    query.reset();
    search.focus();
    draw();
  });
  return {
    set(notes) {
      index = createAlbumIndex(notes, english);
      fillYears(year, index.years);
    },
    visible() {
      const { matches, photos } = index.search({ query: query(), year: year.value,
        source: source.value });
      showCount(count, matches, photos);
      reset.hidden = !query() && !year.value && source.value === "all";
      return matches;
    },
    language() {
      const selected = source.value;
      fillYears(year, index.years);
      source.replaceChildren(...sourceOptions());
      source.value = selected;
      reset.textContent = lifePhrase("清空筛选", "Clear filters");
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
  const reset = lifeNode("button", "text-button", lifePhrase("清空筛选", "Clear filters"), true);
  reset.type = "button";
  reset.hidden = true;
  reset.dataset.albumReset = "";
  const summary = lifeNode("div", "album-filter-summary");
  summary.append(count, reset);
  host.append(filterField("查找回忆", "Find memories", search),
    filterField("年份", "Year", year), filterField("来源", "Source", source), summary);
  root.before(host);
  return bindAlbumFilter({ search, year, source, count, reset }, draw);
}
