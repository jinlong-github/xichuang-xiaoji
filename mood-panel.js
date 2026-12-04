import { moods } from "./life-model.js";
import { mountSharedChannel, sharedText } from "./shared-channel.js";
import { lifeAllowed, lifeLabel, lifeNode, lifeNotice, lifePhrase } from "./life-ui.js";

function moodOptions(root) {
  const choices = root.querySelector("[data-mood-options]");
  for (const mood of moods) {
    const label = lifeNode("label", "life-mood-choice");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "mood";
    radio.value = mood.id;
    radio.required = true;
    const span = lifeNode("span", "life-mood-label", mood.icon + " " + mood.cn);
    span.dataset.englishText = mood.icon + " " + mood.en;
    label.append(radio, span);
    choices.append(label);
  }
}

function feeling(entry, cn, en) {
  const column = lifeNode("div", "life-feeling");
  column.append(lifeLabel("span", "life-feeling-owner", cn, en));
  const mood = moods.find(mood => mood.id === entry?.mood);
  if (!mood) column.append(lifeLabel("span", "life-hint", "未分享", "Not shared"));
  else {
    column.append(lifeLabel("strong", "life-feeling-mood", mood.icon + " " + mood.cn,
      mood.icon + " " + mood.en));
    if (entry.note) column.append(lifeNode("p", "life-feeling-note", entry.note, true));
  }
  return column;
}

function paintHistory(state) {
  const data = state.meta.fresh ? state.data : null;
  const key = JSON.stringify([data?.days, state.meta.member, document.documentElement.lang]);
  if (key === state.historyKey) return;
  state.historyKey = key;
  const host = state.root.querySelector("[data-mood-history]");
  if (!data?.ready) {
    host.replaceChildren(lifeLabel("p", "life-hint", "暂无可显示的心情。", "No moods to show."));
    return;
  }
  host.replaceChildren(...data.days.map(day => {
    const card = lifeNode("article", "life-mood-day");
    card.dataset.moodDay = day.day;
    const date = lifeNode("time", "", day.day, true);
    date.dateTime = day.day;
    const columns = lifeNode("div", "life-feeling-grid");
    const own = feeling(day.own, "我", "Me");
    own.dataset.feeling = "own";
    const other = feeling(day.other, "对方", "Partner");
    other.dataset.feeling = "other";
    columns.append(own, other);
    card.append(date, columns);
    return card;
  }));
}

function resetMood(state) {
  state.form.reset();
  const own = state.data?.days[0]?.own;
  if (own) {
    state.form.elements.mood.value = own.mood;
    state.form.elements.note.value = own.note;
  }
  state.revision = state.data?.revision ?? null;
  state.dirty = false;
}

function controls(state) {
  const { root, data, meta } = state;
  const stale = state.dirty && state.revision !== data?.revision;
  const allowed = Boolean(data?.ready && lifeAllowed(meta, "notesEdit"));
  root.querySelector("[data-mood-fields]").disabled = !data?.ready || !meta.member;
  root.querySelector('[data-mood-form] [type="submit"]').disabled = !allowed || stale;
  root.querySelector("[data-mood-clear]").disabled = !allowed || !data?.days[0]?.own || stale;
  root.querySelector("[data-mood-reload]").hidden = !stale;
  sharedText(root.querySelector("[data-mood-edit-hint]"),
    stale ? "当天心情已在其他页面修改，请重新读取后再提交。" : "",
    stale ? "Today's mood changed elsewhere. Reload before sharing again." : "");
  const waiting = !meta.member ? ["仅两位情侣成员可以使用。", "For the two partners only."] :
    data && !data.ready ? ["等待对方绑定并启用账号。", "Waiting for your partner."] :
      !meta.fresh ? ["暂未同步。", "Not synced yet."] :
        !meta.editable ? ["当前为只读。", "Read-only access."] :
          ["心情只分享给当前伴侣。", "Shared with your current partner."];
  lifeNotice(root.querySelector("[data-mood-status]"), meta, waiting);
}

function paint(state, data, meta) {
  const key = JSON.stringify([meta.identity, data?.pairVersion, data?.today]);
  state.data = data;
  state.meta = meta;
  if (state.identityKey !== key || (!state.dirty && state.revision !== data?.revision)) {
    state.identityKey = key;
    resetMood(state);
  }
  controls(state);
  paintHistory(state);
}

async function save(state, action) {
  const data = state.data;
  if (!data?.ready || !lifeAllowed(state.meta, "notesEdit")) return;
  if (state.dirty && state.revision !== data.revision) return;
  const input = { action, day: data.today, pairVersion: data.pairVersion,
    revision: state.revision };
  if (action === "set") {
    input.mood = state.form.elements.mood.value;
    input.note = state.form.elements.note.value;
  }
  if (await state.channel.put(input)) {
    resetMood(state);
    controls(state);
  }
}

export function mountMood(root) {
  const state = { root, form: root.querySelector("[data-mood-form]"), dirty: false };
  moodOptions(root);
  state.form.addEventListener("input", () => { state.dirty = true; });
  state.form.addEventListener("submit", event => {
    event.preventDefault();
    save(state, "set");
  });
  root.querySelector("[data-mood-clear]").addEventListener("click", () => {
    if (window.confirm(lifePhrase("清除自己今天的心情？", "Clear your mood for today?"))) {
      save(state, "clear");
    }
  });
  root.querySelector("[data-mood-reload]").addEventListener("click", () => {
    resetMood(state);
    controls(state);
  });
  root.querySelector("[data-mood-sync]").addEventListener("click", () => state.channel.sync());
  state.channel = mountSharedChannel({ root, path: "/api/room/mood", field: "mood",
    partnerOnly: true, render: (data, meta) => paint(state, data, meta) });
}
