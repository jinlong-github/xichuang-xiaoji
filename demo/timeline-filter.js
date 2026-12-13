import { committedSearch } from "./search-input.js";
import { journeyStages } from "./journey-data.js";
import { action, element } from "./journal-view.js";

function picker(root, id, cn, en, options, draw) {
  const label = element("label");
  const title = element("span", cn);
  title.dataset.englishText = en;
  const select = element("select");
  select.id = "timeline-" + id;
  for (const [value, text, english] of options) {
    const option = new Option(text, value);
    if (english) option.dataset.englishText = english;
    select.add(option);
  }
  select.addEventListener("change", draw);
  label.append(title, select);
  root.append(label);
  return select;
}

export function mountTimelineFilter(draw) {
  const root = element("div", "", "timeline-filters");
  const input = document.querySelector("#search");
  const query = committedSearch(input, draw);
  const order = document.querySelector("#story-order");
  order.addEventListener("change", draw);
  const year = picker(root, "year", "年份", "Year", [["", "全部年份", "All years"]], draw);
  const stage = picker(root, "stage", "阶段", "Stage", [
    ["", "全部阶段", "All stages"], ...journeyStages.map(item => [item.id, item.label])
  ], draw);
  const media = picker(root, "media", "内容", "Content", [
    ["", "全部内容", "Any format"], ["photos", "有照片", "With photos"], ["text", "纯文字", "Text only"]
  ], draw);
  const reset = action("清空筛选", () => {
    year.value = stage.value = media.value = input.value = "";
    if (query()) input.dispatchEvent(new Event("input"));
    else draw();
    input.focus();
  });
  reset.dataset.englishText = "Clear filters";
  reset.className = "text-button";
  root.append(reset);
  document.querySelector(".timeline-toolbar").append(root);
  return {
    setYears(values) {
      const selected = year.value;
      year.replaceChildren(year.options[0], ...values.map(value => new Option(value, value)));
      year.value = values.includes(selected) ? selected : "";
    },
    read() {
      const active = Boolean(query() || year.value || stage.value || media.value);
      reset.disabled = !active;
      return { active, query: query(), year: year.value, stage: stage.value,
        media: media.value, order: order.value };
    }
  };
}
