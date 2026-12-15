import { accessState, apiFetch, can, canReadPrivate } from "./access.js";
import { mountSharedChannel, sharedText } from "./shared-channel.js";
import { lifeAllowed, lifeNode, lifeLabel, lifePhrase } from "./life-ui.js";
import { dayDate } from "./together-data.js";
import { answerMemory } from "./daily-answer-model.js";

const markup = `<button type="button" class="text-button" data-answer-open aria-expanded="false"
  data-english-text="Answer separately">分别作答</button>
<div class="answer-panel" data-answer-panel hidden>
  <p class="life-hint"
    data-english-text="Both answers are revealed after each of you submits.">
    两人都提交后才互见回答，随时可以撤回自己的回答。</p>
  <form class="room-form" data-answer-form>
    <label><span data-english-text="My answer">我的回答</span>
      <textarea name="answer" maxlength="600" rows="3" required></textarea></label>
    <div class="room-actions">
      <button type="submit" class="button" data-answer-save disabled
        data-english-text="Share answer">提交回答</button>
      <button type="button" class="text-button" data-answer-clear disabled
        data-english-text="Withdraw mine">撤回我的回答</button>
      <button type="button" class="text-button" data-answer-reload hidden
        data-english-text="Discard draft and reload">放弃草稿并读取</button>
    </div>
  </form>
  <div data-answer-visible class="answer-visible"></div>
  <div class="room-actions">
    <button type="button" class="text-button" data-answer-memory hidden
      data-english-text="Save my answer as a memory">把我的回答写成小记</button>
    <button type="button" class="text-button" data-answer-history disabled
      aria-expanded="false" data-english-text="Recent answers">最近七天</button>
  </div>
  <p data-answer-status class="room-status" role="status" translate="no"></p>
  <div data-answer-history-list class="answer-history" hidden></div>
</div>`;

function member() {
  return canReadPrivate() && ["longlong", "jingjing"].includes(accessState().user?.slot);
}

function find(state, name) {
  return state.host.querySelector("[data-answer-" + name + "]");
}

function sameTopic(a, b) {
  return Boolean(a && b && a.day === b.day && a.offset === b.offset);
}

function resetDraft(state) {
  const value = state.data;
  const text = value?.own || "";
  if (state.input.value !== text) state.input.value = text;
  state.base = value ? { day: value.day, offset: value.offset, revision: value.revision } : null;
  state.dirty = false;
}

function closeHistory(state) {
  state.historyVersion++;
  find(state, "history-list").replaceChildren();
  find(state, "history-list").hidden = true;
  find(state, "history").setAttribute("aria-expanded", "false");
}

function staleDraft(state) {
  return state.dirty && (!sameTopic(state.base, state.data) ||
    state.base?.revision !== state.data?.revision);
}

function ready(state) {
  return Boolean(state.meta?.fresh && state.data?.ready &&
    sameTopic(state.data, state.topic) && member());
}

function archive(state, item) {
  if (!ready(state) || !item.own || !can("notesCreate")) return;
  const accepted = window.confirm(lifePhrase(
    "仅将我的已保存回答带入私密小记。小记对授权成员及管理员可见，继续吗？",
    "Copy only my saved answer into a private note visible to authorized members and admins?"));
  if (accepted) state.write(answerMemory(item, accessState().user.slot,
    document.documentElement.lang === "en"));
}

function answerColumns(item) {
  const columns = lifeNode("div", "life-feeling-grid");
  const own = lifeNode("div", "life-feeling");
  own.append(lifeLabel("span", "life-feeling-owner", "我", "Me"));
  own.append(item.own ? lifeNode("p", "life-feeling-note", item.own, true) :
    lifeLabel("span", "life-hint", "尚未作答", "Not answered"));
  const other = lifeNode("div", "life-feeling");
  other.dataset.answerPartner = "";
  other.append(lifeLabel("span", "life-feeling-owner", "对方", "Partner"));
  if (item.other) other.append(lifeNode("p", "life-feeling-note", item.other, true));
  else other.append(item.partnerAnswered ?
    lifeLabel("span", "life-hint", "对方已作答，等你提交后互见", "Answered; submit to reveal") :
    lifeLabel("span", "life-hint", "等待对方作答", "Not answered yet"));
  columns.append(own, other);
  return columns;
}

function controls(state) {
  const { data, meta } = state;
  const synced = ready(state);
  const stale = staleDraft(state);
  const allowed = synced && lifeAllowed(meta, "notesEdit") && !state.saving;
  find(state, "save").disabled = !allowed || stale;
  find(state, "clear").disabled = !allowed || !data?.own || stale;
  find(state, "reload").hidden = !stale;
  state.input.disabled = !meta?.member || !data?.ready;
  state.input.readOnly = Boolean(state.saving || !can("notesEdit") ||
    !sameTopic(data, state.topic));
  find(state, "memory").hidden = !synced || !data?.own || !can("notesCreate");
  find(state, "history").disabled = !synced;
  const message = stale ? ["题目或回答已更新，草稿仍保留。请重新读取后再提交。",
    "The question or answer changed. Your draft is kept; reload before saving."] :
    !meta?.member ? ["仅两位情侣成员可作答。", "For the two partners only."] :
      data && !data.ready ? ["等待对方绑定账号。", "Waiting for your partner."] :
        !synced ? ["正在同步题目…", "Syncing the question…"] :
          meta.message || ["自愿回答，不催促。", "Answer whenever you like."];
  sharedText(find(state, "status"), ...message);
}

function paint(state, data, meta) {
  const identity = JSON.stringify([meta.identity, data?.pairVersion]);
  const changed = identity !== state.identity;
  const signature = JSON.stringify([data?.day, data?.offset, data?.own, data?.other,
    data?.partnerAnswered, meta.fresh, document.documentElement.lang]);
  state.data = data;
  state.meta = meta;
  if (changed) {
    state.identity = identity;
    resetDraft(state);
    closeHistory(state);
  } else if (!state.dirty) resetDraft(state);
  if (state.signature !== signature || changed) {
    state.signature = signature;
    const host = find(state, "visible");
    host.replaceChildren();
    if (ready(state)) host.append(answerColumns(data));
    if (!find(state, "history-list").hidden) closeHistory(state);
  }
  controls(state);
}

async function save(state, action) {
  if (!ready(state) || staleDraft(state) || !lifeAllowed(state.meta, "notesEdit")) return;
  if (state.saving) return;
  const data = state.data;
  const input = { action, day: data.day, offset: data.offset, pairVersion: data.pairVersion,
    revision: data.revision };
  if (action === "set") {
    if (!state.form.reportValidity()) return;
    input.text = state.input.value;
  } else if (!window.confirm(lifePhrase("撤回自己的回答？", "Withdraw your answer?"))) return;
  state.saving = true;
  controls(state);
  try {
    if (await state.channel.put(input)) {
      resetDraft(state);
      closeHistory(state);
    }
  } finally {
    state.saving = false;
    controls(state);
  }
}

function historyCard(state, item) {
  const card = lifeNode("details", "life-mood-day");
  const heading = lifeNode("summary", "answer-history-heading");
  heading.append(lifeNode("time", "", dayDate(item.day), true));
  heading.append(lifeLabel("span", "", ...item.prompt));
  card.append(heading, answerColumns(item));
  if (item.own && can("notesCreate")) {
    const button = lifeLabel("button", "text-button", "把我的回答写成小记", "Save my answer");
    button.type = "button";
    button.addEventListener("click", () => archive(state, item));
    card.append(button);
  }
  return card;
}

async function history(state) {
  const host = find(state, "history-list");
  if (!host.hidden) return closeHistory(state);
  if (!ready(state)) return;
  host.hidden = false;
  find(state, "history").setAttribute("aria-expanded", "true");
  const epoch = ++state.historyVersion;
  const identity = state.identity;
  host.replaceChildren(lifeLabel("p", "life-hint", "读取中…", "Loading…"));
  try {
    const result = await apiFetch("/api/room/answers/history");
    if (epoch !== state.historyVersion || identity !== state.identity || !ready(state) ||
      result.pairVersion !== state.data.pairVersion) return;
    const nodes = result.history.map(item => historyCard(state, item));
    host.replaceChildren(...(nodes.length ? nodes :
      [lifeLabel("p", "life-hint", "最近七天还没有回答。", "No recent answers.")]));
  } catch {
    if (epoch === state.historyVersion) host.replaceChildren(
      lifeLabel("p", "life-hint", "读取失败，请关闭后重试。", "Close and retry."));
  }
}

function toggle(state, open) {
  find(state, "panel").hidden = !open;
  find(state, "open").setAttribute("aria-expanded", String(open));
  if (!open) return closeHistory(state);
  if (!state.channel) {
    state.channel = mountSharedChannel({ root: find(state, "panel"),
      path: "/api/room/answers", field: "answer", partnerOnly: true,
      render: (data, meta) => paint(state, data, meta) });
  } else state.channel.sync();
}

export function mountDailyAnswers(card, write) {
  const host = lifeNode("div", "answer-tools");
  host.innerHTML = markup;
  card.append(host);
  const state = { host, write, form: host.querySelector("[data-answer-form]"),
    dirty: false, historyVersion: 0 };
  state.input = state.form.elements.answer;
  state.form.addEventListener("input", () => {
    state.dirty = true;
    controls(state);
  });
  state.form.addEventListener("submit", event => { event.preventDefault(); save(state, "set"); });
  find(state, "clear").onclick = () => save(state, "clear");
  find(state, "reload").onclick = () => { resetDraft(state); controls(state); };
  find(state, "memory").onclick = () => archive(state, state.data);
  find(state, "history").onclick = () => history(state);
  find(state, "open").onclick = () => toggle(state, find(state, "panel").hidden);
  const gate = () => {
    host.hidden = !member();
    if (host.hidden) toggle(state, false);
  };
  window.addEventListener("access:changed", gate);
  gate();
  return value => {
    const next = { day: value.day, offset: value.question };
    if (sameTopic(state.topic, next)) return;
    state.topic = next;
    if (state.channel && !find(state, "panel").hidden) {
      if (state.meta) {
        state.signature = undefined;
        paint(state, state.data, state.meta);
      }
      state.channel.sync();
    }
  };
}
