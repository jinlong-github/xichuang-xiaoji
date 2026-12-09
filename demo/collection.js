import { drawTimeline } from "./timeline.js";
import { memoryPage, replacePage } from "./pagination.js";
import { uiMessage, original } from "./language.js";
import { notes } from "./sample-data.js";
import { journeyStages, stageOf } from "./journey-data.js";
import { findNotes } from "./markdown.js";
import { draftAction } from "./note-files.js";
import { element, action } from "./journal-view.js";
import { memoryImage, memoryExcerpt, openMemory } from "./memory-ui.js";
import { memoryDate } from "./album-date.js";
import { accessState, can, canReadPrivate } from "./access.js";
import { previewMode } from "./preview-mode.js";
import { sameMemoryList } from "./memory-list.js";

const chapterLines = [
  "故事开始的地方，是刚好遇见你。",
  "从一句晚安开始，慢慢了解你的世界。",
  "把想念走成距离，把屏幕里的你带到身边。",
  "从这一刻起，每个以后都想和你一起。",
  "平凡日子里，你是我最想收藏的温柔。"
];
const stageSymbols = ["✦", "✉", "❋", "♡", "☀"];

function readSource() {
  try { return localStorage.getItem("xichuang-collection") || "sample"; }
  catch { return "sample"; }
}

function sourceNotes(state) {
  return state.source === "personal" ? state.personal : notes;
}

function paintTabs(state) {
  const parent = document.querySelector("#journey-tabs");
  const entries = sourceNotes(state);
  const tabs = journeyStages.map((stage, index) => {
    const button = action("", () => {
      state.stage = stage.id;
      paintStage(state);
      parent.querySelector('[aria-selected="true"]').focus({ preventScroll: true });
    });
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(state.stage === stage.id));
    button.setAttribute("aria-controls", "chapter");
    button.id = "stage-" + stage.id;
    button.tabIndex = state.stage === stage.id ? 0 : -1;
    const symbol = element("span", stageSymbols[index], "stage-icon");
    symbol.setAttribute("aria-hidden", "true");
    button.append(symbol, element("span", stage.label, "stage-label"));
    const count = entries.filter(note => stageOf(note).id === stage.id).length;
    button.append(element("small", count ? count + " 段回忆" : "等你记录"));
    button.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      let target = (index + step + journeyStages.length) % journeyStages.length;
      if (event.key === "Home") target = 0;
      if (event.key === "End") target = journeyStages.length - 1;
      state.stage = journeyStages[target].id;
      paintStage(state);
      parent.querySelector('[aria-selected="true"]').focus();
    });
    return button;
  });
  parent.replaceChildren(...tabs);
}

function memoryField(note, tag, text, style) {
  const item = element(tag, text, style);
  return note.voices ? item : original(item);
}

function paintChapter(state) {
  state.chapterUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
  const container = document.querySelector("#chapter");
  const index = journeyStages.findIndex(stage => stage.id === state.stage);
  const stage = journeyStages[index];
  const matches = findNotes(sourceNotes(state)).filter(note => stageOf(note).id === stage.id);
  const note = matches.at(stage.id === "daily" ? 0 : -1);
  container.setAttribute("aria-labelledby", "stage-" + stage.id);
  if (!note) {
    const empty = element("div", "", "chapter-empty");
    const title = can("notesCreate") ? "写下属于我们的" + stage.label : "这段回忆还在收藏中";
    empty.append(element("span", "♡", "empty-heart"), element("h3", title));
    empty.append(element("p", chapterLines[index]));
    const write = action("开始记录", () => state.write(stage.id));
    write.className = "button";
    if (can("notesCreate")) empty.append(write);
    container.replaceChildren(empty);
    return;
  }
  const image = element("div", "", "chapter-photo");
  image.append(memoryImage(note, state.chapterUrls, false));
  const copy = element("div", "", "chapter-copy");
  const meta = element("p", memoryDate(note, "."), "chapter-date");
  meta.append(" · ", memoryField(note, "span", note.place));
  const button = action("读这段回忆", () => openMemory(note));
  button.className = "button";
  copy.append(element("span", stage.label, "chapter-stage"), meta);
  copy.append(memoryField(note, "h3", note.title));
  copy.append(memoryField(note, "p", memoryExcerpt(note), "chapter-excerpt"), button);
  copy.append(element("p", chapterLines[index], "chapter-note"));
  const article = element("article", "", "chapter-card");
  article.append(image, copy);
  container.replaceChildren(article);
}

function dailyCard(note, state) {
  const item = element("li");
  const button = action("", () => openMemory(note));
  button.className = "moment-card";
  const picture = element("div", "", "moment-image");
  picture.append(memoryImage(note, state.urls));
  const copy = element("span", "", "moment-copy");
  const date = element("time", memoryDate(note, "."));
  date.dateTime = note.time ? note.date + "T" + note.time + ":00+08:00" : note.date;
  const meta = element("span", "", "moment-meta");
  meta.append(date, element("span", stageOf(note).label));
  copy.append(meta, memoryField(note, "strong", note.title));
  copy.append(memoryField(note, "span", memoryExcerpt(note), "moment-text"));
  const place = note.place ? "♡ " + note.place : "♡ " + stageOf(note).label;
  const footer = element("span", "", "moment-footer");
  footer.append(memoryField(note, "span", place, "moment-place"));
  footer.append(element("span", "翻开回忆", "moment-open"));
  copy.append(footer);
  button.append(picture, copy);
  item.append(button);
  return item;
}

function translatedFields(note) {
  if (!note.voices || document.documentElement.lang !== "en") return [];
  return [note.title, note.place, note.excerpt, ...note.tags, ...note.voices].map(uiMessage);
}

function paintDaily(state) {
  state.urls.splice(0).forEach(url => URL.revokeObjectURL(url));
  const query = document.querySelector("#search").value;
  const list = findNotes(sourceNotes(state), query, translatedFields);
  if (document.querySelector("#story-order").value === "oldest") list.reverse();
  const timeline = document.querySelector("#timeline");
  const view = memoryPage(list, state.page);
  state.page = view.page;
  const output = state.layout === "axis" ?
    drawTimeline(view.items, state.urls, view.start, view.page + 1 < view.pages) :
    element("ul", "", "moment-grid");
  if (state.layout === "cards") output.append(...view.items.map(note => dailyCard(note, state)));
  const hint = query ? "换一个日期、地名或关键词试试。" : "写下今天，时光就从这里开始。";
  const empty = element("div", "", "timeline-empty");
  empty.append(element("p", query ? "没有找到这段回忆" : "这里还等着第一段回忆"));
  empty.append(element("p", hint));
  replacePage(timeline, list.length ? output : empty, view, page => {
    state.page = page;
    paintDaily(state);
  });
  const matches = document.querySelector("#matches");
  matches.dataset.englishText = list.length + (list.length === 1 ? " memory" : " memories") +
    " found";
  matches.textContent = "找到 " + list.length + " 段回忆";
}

function paintStage(state) {
  paintTabs(state);
  paintChapter(state);
}

function render(state) {
  document.querySelector("#axis-source").value = state.source;
  for (const button of document.querySelectorAll("[data-source]")) {
    button.setAttribute("aria-pressed", String(button.dataset.source === state.source));
  }
  document.querySelector("#source-help").textContent = state.source === "sample" ?
    "以下故事按相遇起点模拟，切换「我们的记录」浏览收藏的时光。" :
    previewMode() ? "这里只显示当前浏览器的测试记录，不会上传至正式网站。" :
    canReadPrivate() ? "成员可查看公开与私密记录，修改操作按管理员授权开放。" :
      "这里只展示已公开的记录。游客可以浏览，登录后的指定成员才能修改。";
  paintStage(state);
  paintDaily(state);
}

function syncCollectionAccess(state, refresh, visible) {
  const user = accessState().user;
  const readable = canReadPrivate();
  if (state.identity === user?.id && state.slot === user?.slot && state.readable === readable) {
    return paintChapter(state);
  }
  state.identity = user?.id;
  state.slot = user?.slot;
  state.preferPersonal = false;
  state.readable = readable;
  state.version++;
  state.personal = [];
  state.page = 0;
  render(state);
  if (visible()) refresh();
}

function bindLayout(state) {
  const buttons = document.querySelectorAll("[data-layout]");
  for (const button of buttons) {
    button.addEventListener("click", () => {
      state.layout = button.dataset.layout;
      for (const item of buttons) item.setAttribute("aria-pressed", String(item === button));
      paintDaily(state);
    });
  }
  window.addEventListener("journal:language", () => render(state));
}

export function mountCollection(write, visible = () => true, preferPersonal = false) {
  const state = {
    layout: "axis", source: readSource(), stage: "encounter", personal: [], urls: [], page: 0,
    chapterUrls: [],
    write, version: 0,
    preferPersonal, identity: accessState().user?.id, slot: accessState().user?.slot,
    readable: canReadPrivate()
  };
  const selectSource = source => {
    state.source = source;
    state.page = 0;
    try { localStorage.setItem("xichuang-collection", source); }
    catch { /* Keep this visit usable. */ }
    const entries = sourceNotes(state);
    state.stage = journeyStages.find(stage => entries.some(n => stageOf(n).id === stage.id))?.id
      || "encounter";
    render(state);
  };
  const refresh = async (preferPersonal = false) => {
    state.preferPersonal ||= preferPersonal;
    const version = ++state.version;
    try {
      const values = await draftAction("getAll");
      if (version !== state.version) return;
      const changed = !sameMemoryList(state.personal, values);
      if (changed) state.personal = values;
      if (state.preferPersonal) {
        state.preferPersonal = false;
        selectSource("personal");
      } else if (changed && state.source === "personal") render(state);
    } catch {
      if (version === state.version && state.source === "personal") {
        document.querySelector("#source-help").textContent = "记录暂时无法读取，请检查网络后重试。";
      }
    }
  };
  document.querySelectorAll("[data-source]").forEach(button => {
    button.addEventListener("click", () => {
      state.preferPersonal = false;
      selectSource(button.dataset.source);
    });
  });
  document.querySelector("#axis-source").onchange = event => {
    state.preferPersonal = false;
    selectSource(event.target.value);
  };
  bindLayout(state);
  const resetPage = () => { state.page = 0; paintDaily(state); };
  document.querySelector("#search").addEventListener("input", resetPage);
  document.querySelector("#story-order").addEventListener("change", resetPage);
  window.addEventListener("access:changed", () => syncCollectionAccess(state, refresh, visible));
  render(state);
  refresh();
  return refresh;
}
