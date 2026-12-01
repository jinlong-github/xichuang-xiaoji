import { setSamplePhoto } from "./sample-photo.js";
import { encounterAnniversary } from "./story-time.js";

const calendar = globalThis.Occasions;
const storageKey = "xichuang-xiaoji.anniversary.v1";
const sample = encounterAnniversary;
let localDay = null;
let dayLoaded = false;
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

function readDay() {
  if (dayLoaded) return;
  dayLoaded = true;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.name === "生日示例" && saved.month === 4 && saved.day === 18) return;
    if (saved && typeof saved.name === "string" && saved.name.trim()
      && calendar.validDay(saved.month, saved.day)) {
      localDay = {name: saved.name.trim().slice(0, 60), month: saved.month, day: saved.day};
    }
  } catch {
    // This setting still works for the current visit when storage is unavailable.
  }
}

function saveDay(value) {
  localDay = value;
  try {
    if (value) localStorage.setItem(storageKey, JSON.stringify(value));
    else localStorage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

function renderCalendar(card) {
  clearTimeout(dayTimer);
  const record = localDay || sample;
  const result = calendar.countdown(record.month, record.day);
  const name = node("h3", record.name);
  const count = node("p", undefined, "activity-number");
  if (result.days) {
    count.append("还剩 ", node("strong", String(result.days)), " 天");
  } else {
    count.append(node("strong", "就是今天", "activity-today"));
  }
  const [year, month, day] = result.date.split("-").map(Number);
  const text = year + " 年 " + month + " 月 " + day + " 日";
  card.replaceChildren(node("p", localDay ? "我的纪念日" : "下一次相遇纪念日", "muted"));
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
  form.append(node("h3", "生日或纪念日"), field("名称", name), dates);
  form.append(node("p", "每年重复。2 月 29 日在平年按 2 月 28 日计算。", "muted"));
  const actions = node("div", undefined, "row");
  actions.append(submit);
  if (localDay) actions.append(button("清除设置", () => updateDay(container, null), true));
  form.append(actions, status);
  form.addEventListener("input", () => {
    day.setCustomValidity("");
    name.setCustomValidity("");
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const value = {name: name.value.trim(), month: month.valueAsNumber, day: day.valueAsNumber};
    if (!value.name) name.setCustomValidity("请填写纪念日名称");
    if (!calendar.validDay(value.month, value.day)) day.setCustomValidity("这个月份没有这一天");
    if (form.reportValidity()) updateDay(container, value);
  });
  return form;
}

function updateDay(container, value) {
  const stored = saveDay(value);
  renderDay(container);
  let message = value ? "已保存到此浏览器。" : "已清除此浏览器中的设置。";
  if (!stored) message = "浏览器存储不可用，修改仅对当前页面有效。";
  container.querySelector('[role="status"]').textContent = message;
  container.querySelector('button[type="submit"]').focus();
}

export function renderDay(container) {
  readDay();
  const card = node("section", undefined, "activity-calendar panel");
  const layout = node("div", undefined, "activity-layout");
  layout.append(card, dayForm(container, localDay || sample));
  container.replaceChildren(layout);
  renderCalendar(card);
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
    if (!answer.value.trim()) answer.setCustomValidity("请先写下一个地点");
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
      const right = playing.guess.normalize("NFKC") === card.place.normalize("NFKC");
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
