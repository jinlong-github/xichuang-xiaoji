import { participants } from "./participants.js";
import { storyMoment } from "./story-time.js";
import { memoryDate } from "./album-date.js";

export function newConsent() {
  return { share: [false, false], ai: [false, false] };
}

export function shared(record) {
  return record.share.every(Boolean);
}

export function searchable(record) {
  return shared(record) && record.ai.every(Boolean);
}

export function changeConsent(record, actor, purpose, allowed) {
  if (purpose === "ai" && !shared(record)) return;
  record[purpose][actor] = allowed;
  if (purpose === "share" && !allowed) record.ai.fill(false);
}

function namedCheckbox(text) {
  const label = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox";
  label.append(box, document.createTextNode(text));
  return label;
}

function consentSummary(votes) {
  return participants.map((name, index) => name + (votes[index] ? " 已同意" : " 未同意")).join("，");
}

const template = `
  <p class="room-intro">可以切换身份，体验这篇示例小记的共享与撤回。设置只在当前页面生效。</p>
  <div class="room-layout">
    <section class="panel room-controls" aria-label="示例小记的授权">
      <h2>一张留给明天的便签</h2>
      <p class="muted">${memoryDate(storyMoment("room"))} · 模拟小记</p>
      <label class="room-role">以谁的身份体验 <select id="room-role"></select></label>
      <div id="room-share"></div><small id="room-share-status"></small>
      <div id="room-ai"></div><small id="room-ai-status"></small>
    </section>
    <section class="panel room-preview" aria-live="polite" aria-label="授权结果">
      <h2>两人看到的内容</h2>
      <p id="room-result"></p>
      <blockquote id="room-body">吃完草莓蛋糕的晚上，我们把写着“明天也见面”的便签夹进了书里。</blockquote>
      <p id="room-index"></p>
    </section>
  </div>`;

export function mountRoom(root) {
  root.innerHTML = template;
  const model = newConsent();
  const select = root.querySelector("#room-role");
  participants.forEach((name, i) => select.add(new Option(name, String(i))));
  const share = namedCheckbox("我同意将这篇小记共享给两人");
  const ai = namedCheckbox("我另外同意这篇小记用于 AI 检索");
  root.querySelector("#room-share").append(share);
  root.querySelector("#room-ai").append(ai);
  function redraw() {
    const actor = Number(select.value);
    const visible = shared(model);
    share.firstChild.checked = model.share[actor];
    ai.firstChild.checked = model.ai[actor];
    ai.firstChild.disabled = !visible;
    root.querySelector("#room-share-status").textContent = consentSummary(model.share);
    root.querySelector("#room-ai-status").textContent = consentSummary(model.ai);
    root.querySelector("#room-body").hidden = !visible;
    root.querySelector("#room-result").textContent = visible
      ? "双方已同意，示例小记已在这张共享页展开。" : "等待双方同意，共享页暂时收起正文。";
    root.querySelector("#room-index").textContent = searchable(model)
      ? "按当前授权，这篇可以进入 AI 检索范围。演示中未连接模型。"
      : "这篇尚未进入 AI 检索范围。";
  }
  function bind(box, purpose) {
    box.addEventListener("change", () => {
      changeConsent(model, Number(select.value), purpose, box.checked);
      redraw();
    });
  }
  bind(share.firstChild, "share");
  bind(ai.firstChild, "ai");
  select.addEventListener("change", redraw);
  redraw();
}
