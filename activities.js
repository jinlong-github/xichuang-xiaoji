import { uiMessage, original } from "./language.js";
import { setSamplePhoto } from "./sample-photo.js";
import { encounterAnniversary } from "./story-time.js";
import { accessState, apiFetch, can, requirePermission } from "./access.js";

const calendar = globalThis.Occasions;
const sample = encounterAnniversary;
let localDay = null;
let dayRevision = null;
let dayVersion = 0;
let dayTimer;
let playing = null;

function node(tag, text, style) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (style) item.className = style;
  return item;
}

function button(title, run, secondary = false) {
  const item = node("button", title, secondary ? "button secondary" : "button");
  item.type = "button";
  item.addEventListener("click", run);
  return item;
}


function renderCalendar(card) {
  clearTimeout(dayTimer);
  const record = localDay || sample;
  const result = calendar.countdown(record.month, record.day);
  const name = node("h3", record.name);
  if (localDay) original(name);
  const count = node("p", undefined, "activity-number");
  if (result.days) {
    count.append("还剩 ", node("strong", String(result.days)), " 天");
  } else {
    count.append(node("strong", "就是今天", "activity-today"));
  }
  const [year, month, day] = result.date.split("-").map(Number);
  const text = year + " 年 " + month + " 月 " + day + " 日";
  card.replaceChildren(node("p", localDay ? "我们的纪念日" : "下一次相遇纪念日", "muted"));
  card.append(name, count);
  card.append(node("p", text + " · 北京时间", "muted"));
  // Refresh the count even when the tab is left open overnight.
  const beijingDay = 86400000;
  const elapsed = (Date.now() + 8 * 3600000) % beijingDay;
  dayTimer = setTimeout(() => renderCalendar(card), beijingDay - elapsed + 100);
}

function field(labelText, input) {
  const label = node("label", labelText, "field");
  label.append(input);
  return label;
}

function numberField(min, max, value) {
  const input = node("input");
  input.type = "number";
  input.inputMode = "numeric";
  input.min = String(min);
  input.max = String(max);
  input.value = String(value);
  input.required = true;
  return input;
}

function dayForm(container, record) {
  const form = node("form", undefined, "activity-form panel stack");
  const name = node("input");
  name.required = true;
  name.maxLength = 60;
  name.value = record.name;
  name.placeholder = "例如，她的生日";
  const month = numberField(1, 12, record.month);
  const day = numberField(1, 31, record.day);
  const dates = node("div", undefined, "activity-dates");
  dates.append(field("月", month), field("日", day));
  const submit = node("button", "保存日期", "button");
  submit.type = "submit";
  const status = node("p", "", "muted");
  status.setAttribute("role", "status");
  const notice = node("p", "", "muted");
  notice.dataset.dayPermissions = "";
  notice.setAttribute("role", "status");
  form.append(node("h3", "生日或纪念日"), field("名称", name), dates);
  form.append(node("p", "每年重复。2 月 29 日在平年按 2 月 28 日计算。", "muted"));
  const actions = node("div", undefined, "row");
  actions.append(submit);
  if (localDay) actions.append(button("清除设置", () => updateDay(container, null), true));
  form.append(actions, status, notice);
  form.addEventListener("input", () => {
    day.setCustomValidity("");
    name.setCustomValidity("");
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const value = {name: name.value.trim(), month: month.valueAsNumber, day: day.valueAsNumber};
    if (!value.name) name.setCustomValidity(uiMessage("请填写纪念日名称"));
    if (!calendar.validDay(value.month, value.day)) day.setCustomValidity(uiMessage("这个月份没有这一天"));
    if (form.reportValidity()) updateDay(container, value);
  });
  return form;
}

async function updateDay(container, value) {
  const status = container.querySelector('[role="status"]');
  const form = container.querySelector("form");
  const version = ++dayVersion;
  const identity = accessState().user?.id;
  form.dataset.saving = "true";
  syncDayPermissions(container);
  try {
    requirePermission("anniversaryManage");
    const result = await apiFetch("/api/anniversary", {
      method: value ? "PUT" : "DELETE", body: JSON.stringify({ value, revision: dayRevision })
    });
    if (version !== dayVersion || identity !== accessState().user?.id) return;
    localDay = result.value;
    dayRevision = result.revision;
    if (!can("anniversaryManage")) {
      renderCalendar(container.querySelector(".activity-calendar"));
      return;
    }
    drawDay(container);
    const feedback = value ? "纪念日已更新。" : "已恢复相遇纪念日。";
    container.querySelector('[role="status"]').textContent = feedback;
  } catch (error) {
    if (status) status.textContent = "保存未完成。" + error.message;
  } finally {
    form.dataset.saving = "false";
    syncDayPermissions(container);
  }
}

export function syncDayPermissions(container) {
  const form = container.querySelector("form");
  if (!form) {
    const loaded = container.querySelector(".activity-calendar");
    if (can("anniversaryManage") && loaded) drawDay(container);
    return;
  }
  const allowed = can("anniversaryManage");
  form.querySelectorAll("button").forEach(control => {
    control.disabled = !allowed || form.dataset.saving === "true";
  });
  form.querySelector("[data-day-permissions]").textContent = allowed ? "" :
    "修改纪念日的权限已关闭。填写内容仍保留，重新开启权限后可继续保存。";
}

function drawDay(container) {
  const card = node("section", undefined, "activity-calendar panel");
  const layout = node("div", undefined, "activity-layout");
  layout.append(card);
  if (can("anniversaryManage")) layout.append(dayForm(container, localDay || sample));
  else {
    const notice = node("section", undefined, "panel stack");
    notice.append(node("h3", "一起期待下一个特别的日子"));
    notice.append(node("p", "游客可以浏览纪念日，只有两位成员和管理员可以修改，且需开启纪念日权限。", "muted"));
    layout.append(notice);
  }
  container.replaceChildren(layout);
  renderCalendar(card);
}

export async function renderDay(container) {
  const version = ++dayVersion;
  if (accessState().offline) {
    localDay = null;
    dayRevision = null;
    drawDay(container);
    return;
  }
  container.replaceChildren(node("p", "正在读取纪念日…", "panel"));
  try {
    const result = await apiFetch("/api/anniversary");
    if (version !== dayVersion) return;
    localDay = result.value;
    dayRevision = result.revision;
    drawDay(container);
  } catch (error) {
    if (version !== dayVersion) return;
    container.replaceChildren(node("p", "纪念日暂时无法读取。" + error.message, "panel"));
  }
}

function image(src, description, style) {
  const photo = node("img", undefined, style);
  photo.alt = description;
  const sizes = style ? "(max-width: 42rem) 88vw, (max-width: 80rem) 43vw, 600px" : "9rem";
  setSamplePhoto(photo, src, sizes);
  return photo;
}

function choosePhoto(container, context) {
  const cards = calendar.gamePhotos(context.notes, context.photoURL);
  if (!cards.length) {
    const message = "本册还没有可出题的照片。在有照片的小记里填上地点，就能用它出题。";
    container.replaceChildren(node("p", message, "panel empty"));
    return;
  }
  const panel = node("section", undefined, "panel stack activity-picker");
  const actions = node("div", undefined, "row");
  const start = index => {
    playing = {cards, index, revealed: false, guess: ""};
    renderGame(container, context);
    container.querySelector("h3").focus();
  };
  actions.append(button("随机抽一张", () => start(calendar.nextPhoto(cards.length))));
  panel.append(node("h3", "选一张照片"), actions);
  const grid = node("div", undefined, "activity-thumbs");
  cards.forEach((card, index) => {
    const description = "选择第 " + (index + 1) + " 张照片";
    const pick = button("", () => start(index));
    pick.className = "activity-thumb";
    pick.append(image(card.src, description));
    grid.append(pick);
  });
  panel.append(grid);
  container.replaceChildren(panel);
  actions.firstElementChild.focus();
}

function nextRound(container, context) {
  playing.index = calendar.nextPhoto(playing.cards.length, playing.index);
  playing.revealed = false;
  playing.guess = "";
  renderGame(container, context);
  container.querySelector("h3").focus();
}

function guessForm(onReveal) {
  const form = node("form", undefined, "activity-guess stack");
  const answer = node("input");
  answer.required = true;
  answer.enterKeyHint = "done";
  answer.maxLength = 80;
  answer.autocomplete = "off";
  const submit = node("button", "猜地点", "button");
  submit.type = "submit";
  form.append(field("你记得是哪里？", answer), submit);
  answer.addEventListener("input", () => answer.setCustomValidity(""));
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (!answer.value.trim()) answer.setCustomValidity(uiMessage("请先写下一个地点"));
    if (form.reportValidity()) onReveal(answer.value.trim());
  });
  return form;
}

function gameRound(container, context) {
  const {cards, index, revealed} = playing;
  const card = cards[index];
  const sheet = node("section", undefined, "activity-round panel");
  const photo = image(card.src, "本轮待猜地点的照片", "activity-photo");
  const controls = node("div", undefined, "stack activity-game-controls");
  const title = node("h3", revealed ? card.place : "猜猜这是哪里");
  title.tabIndex = -1;
  controls.append(title);
  if (revealed) {
    if (playing.guess) {
      const guess = playing.guess.normalize("NFKC").toLowerCase();
      const right = [card.place, uiMessage(card.place)].some(p => p.toLowerCase() === guess);
      const feedback = right ? "猜对了！" : "你猜的是“" + playing.guess + "”，这次差了一点。";
      controls.append(node("p", feedback, "muted"));
    }
    controls.append(button("读当天的小记", () => context.openNote(card.noteId)));
    if (cards.length > 1) {
      controls.append(button("再猜一张", () => nextRound(container, context), true));
    }
  } else {
    const reveal = guess => {
      playing.guess = guess;
      playing.revealed = true;
      renderGame(container, context);
      container.querySelector("h3").focus();
    };
    controls.append(guessForm(reveal), button("揭晓地点", () => reveal(""), true));
  }
  controls.append(button("重新选照片", () => choosePhoto(container, context), true));
  sheet.append(photo, controls);
  container.replaceChildren(sheet);
}

export function renderGame(container, context) {
  if (playing) {
    gameRound(container, context);
    return;
  }
  const panel = node("section", undefined, "panel stack activity-invitation");
  panel.append(node("h3", "用一张照片考考彼此"));
  panel.append(node("p", "选一张示例照片，邀请对方猜出回忆里的地点。", "muted"));
  panel.append(button("选一张示例照片", () => choosePhoto(container, context)));
  container.replaceChildren(panel);
}
