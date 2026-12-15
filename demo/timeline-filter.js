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
  const details = element("details", "", "timeline-advanced");
  const summary = element("summary");
  const caption = element("span", "筛选与排序");
  caption.dataset.englishText = "Filters and sort";
  const configured = element("span", "", "timeline-filter-count");
  configured.hidden = true;
  summary.append(caption, configured);
  details.append(summary, root);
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
  const toolbar = document.querySelector(".timeline-toolbar");
  const sortPicker = order.closest(".sort-picker");
  toolbar.append(details);
  const compact = window.matchMedia("(max-width: 40rem)");
  const arrange = () => {
    const active = document.activeElement;
    const focused = details.contains(active) || sortPicker.contains(active) ? active : null;
    if (compact.matches) root.prepend(sortPicker);
    else details.before(sortPicker);
    const remainsVisible = focused && focused !== summary;
    details.open = !compact.matches || Boolean(remainsVisible);
    if (remainsVisible) focused.focus({ preventScroll: true });
  };
  compact.addEventListener("change", arrange);
  arrange();
  let lastCount = 0;
  return {
    setYears(values) {
      const selected = year.value;
      year.replaceChildren(year.options[0], ...values.map(value => new Option(value, value)));
      year.value = values.includes(selected) ? selected : "";
    },
    read() {
      const active = Boolean(query() || year.value || stage.value || media.value);
      const count = [year.value, stage.value, media.value, order.value !== "oldest"]
        .filter(Boolean).length;
      if (count !== lastCount) {
        lastCount = count;
        configured.hidden = !count;
        configured.dataset.englishText = count + " set";
        configured.textContent = count + " 项已设置";
      }
      reset.disabled = !active;
      return { active, query: query(), year: year.value, stage: stage.value,
        media: media.value, order: order.value };
    }
  };
}
