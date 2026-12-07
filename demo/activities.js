import { uiMessage } from "./language.js";
import { setSamplePhoto } from "./sample-photo.js";
import { gamePhotos, nextPhoto } from "./photo-game-model.js";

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

function field(labelText, input) {
  const label = node("label", labelText, "field");
  label.append(input);
  return label;
}

function image(src, description, style) {
  const photo = node("img", undefined, style);
  photo.alt = description;
  const sizes = style ? "(max-width: 42rem) 88vw, (max-width: 80rem) 43vw, 600px" : "9rem";
  setSamplePhoto(photo, src, sizes);
  return photo;
}

function choosePhoto(container, context) {
  const cards = gamePhotos(context.notes, context.photoURL);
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
  actions.append(button("随机抽一张", () => start(nextPhoto(cards.length))));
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
  playing.index = nextPhoto(playing.cards.length, playing.index);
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
