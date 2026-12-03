import { mountSharedChannel, sharedText, sharedStamp } from "./shared-channel.js";

import { companionMarkup } from "./companion-markup.js";

const petArt = `<svg viewBox="0 0 260 156" role="img" aria-label="Bunny">
  <ellipse cx="130" cy="132" rx="96" ry="17" fill="#ead1d4"/>
  <g class="pet-bunny" stroke="#a87987" stroke-width="1.8" stroke-linejoin="round">
    <ellipse cx="174" cy="113" rx="19" ry="17" fill="#fff0dc"/>
    <path d="M86 68C67 47 64 13 82 9c18-4 23 35 26 47M152 57c5-35 12-51 28-45
      18 8 5 44-12 62" fill="#fff4df"/>
    <path d="M87 52Q72 27 82 20t17 36M160 56q7-35 18-35t-8 41"
      fill="#edb1bf" stroke="none"/>
    <ellipse cx="128" cy="106" rx="50" ry="29" fill="#fff4df"/>
    <ellipse cx="93" cy="125" rx="16" ry="9" fill="#fff4df"/>
    <ellipse cx="163" cy="125" rx="16" ry="9" fill="#fff4df"/>
    <ellipse cx="129" cy="76" rx="49" ry="39" fill="#fff5e8"/>
    <circle cx="112" cy="76" r="3.6" fill="#634653" stroke="none"/>
    <circle cx="146" cy="76" r="3.6" fill="#634653" stroke="none"/>
    <ellipse cx="104" cy="88" rx="8" ry="4" fill="#f4b2c4" stroke="none"/>
    <ellipse cx="154" cy="88" rx="8" ry="4" fill="#f4b2c4" stroke="none"/>
    <path d="M125 83q4-5 8 0l-4 4Z" fill="#cb829a" stroke="none"/>
    <path d="M129 87v4q-5 5-8 0m8 0q5 5 8 0" fill="none" stroke="#a87987"/>
    <path d="M123 110q6-7 12 0-6 8-12 0" fill="#d68da7"/>
    <g class="pet-ribbon" stroke="#af708b" fill="#f2b8c7">
      <path d="M128 42q-21-19-24-3-2 15 24 3 21-19 24-3 2 15-24 3Z"/>
      <circle cx="128" cy="42" r="4"/>
    </g>
  </g>
  <g class="pet-stars" fill="#f6ce82" stroke="#c79b73" stroke-width=".7">
    <path d="M45 44l3 7 8 2-7 4-1 8-4-7-8-1 6-5Z"/>
    <path d="M215 58l3 7 8 2-7 4-1 8-4-7-8-1 6-5Z"/>
    <path d="M198 23l2 5 5 1-4 3v6l-3-5-5-1 4-3Z"/>
  </g>
</svg>`;
const careNames = { feed: ["喂了小兔", "fed the bunny"], pet: ["摸摸小兔", "petted the bunny"],
  play: ["陪小兔玩", "played with the bunny"] };
const feelingNames = { miss: ["想你 ♡", "Missing you ♡"], hug: ["给你抱抱", "A little hug"],
  kiss: ["亲亲你", "A little kiss"], goodnight: ["晚安好梦", "Sweet dreams"] };

function setMessage(host, meta, waiting) {
  const node = host.querySelector("[data-shared-status]");
  sharedText(node, ...(meta.message || (meta.busy ? ["正在同步…", "Syncing…"] : waiting)));
}

function petRender(host, data, meta) {
  const art = host.querySelector(".pet-art");
  art.dataset.level = String(data?.level || 1);
  host.querySelector("[data-pet-count]").textContent = data?.count ?? "—";
  host.querySelector("[data-pet-level]").textContent = data?.level ?? "—";
  const level = data?.level || 1;
  const next = [3, 10, 20, 20][level - 1];
  const meter = host.querySelector("progress");
  meter.max = next;
  meter.value = Math.min(data?.count || 0, next);
  const last = host.querySelector("[data-pet-last]");
  const action = careNames[data?.last];
  sharedText(last, action ? data.by + " " + action[0] : "一起照顾这只小兔吧。",
    action ? data.by + " " + action[1] : "Let's take care of our bunny.");
  const resting = data && data.now < data.readyAt;
  for (const button of host.querySelectorAll("[data-care]")) {
    button.disabled = !meta.editable || meta.busy || resting;
  }
  setMessage(host, meta, resting ? ["小兔正在休息…", "Bunny is resting…"] :
    !meta.editable && data ? ["当前为只读。", "Read-only access."] : ["", ""]);
}

function signalLine(node, value, empty) {
  const label = feelingNames[value?.kind];
  sharedText(node, label ? label[0] + " · " + sharedStamp(value.sentAt) : empty[0],
    label ? label[1] + " · " + sharedStamp(value.sentAt) : empty[1]);
}

function signalRender(host, data, meta) {
  host.querySelector("[data-signal-member]").hidden = !meta.member;
  host.querySelector("[data-signal-denied]").hidden = meta.member;
  signalLine(host.querySelector("[data-signal-received]"), data?.received,
    ["暂时没有新的心动信号", "No signal yet"]);
  signalLine(host.querySelector("[data-signal-sent]"), data?.sent,
    ["还没有寄出信号", "You haven't sent a signal"]);
  const resting = data?.sent && data.now < data.sent.sentAt + 8000;
  for (const button of host.querySelectorAll("[data-signal]")) {
    button.disabled = !data?.ready || !meta.editable || meta.busy || resting;
  }
  const waiting = data && !data.ready ? ["等待对方绑定并启用账号。", "Waiting for your partner."] :
    resting ? ["心意已寄出，稍后可以再发送。", "Sent. You can send again shortly."] : ["", ""];
  setMessage(host, meta, waiting);
}

function bindPet(host) {
  host.querySelector(".pet-art").innerHTML = petArt;
  const channel = mountSharedChannel({ root: host, path: "/api/room/pet", field: "pet",
    render: (data, meta) => petRender(host, data, meta) });
  for (const button of host.querySelectorAll("[data-care]")) {
    button.addEventListener("click", () => channel.put({ action: button.dataset.care }));
  }
  host.querySelector("[data-shared-refresh]").addEventListener("click", channel.sync);
}

function bindSignals(host) {
  const channel = mountSharedChannel({ root: host, path: "/api/room/signal", field: "signal",
    partnerOnly: true, permission: "notesCreate", render: (data, meta) =>
      signalRender(host, data, meta) });
  for (const button of host.querySelectorAll("[data-signal]")) {
    button.addEventListener("click", () => channel.put({ kind: button.dataset.signal }));
  }
  host.querySelector("[data-shared-refresh]").addEventListener("click", channel.sync);
}

export function mountCompanion(root) {
  if (!root || root.dataset.mounted) return;
  root.dataset.mounted = "true";
  root.innerHTML = companionMarkup;
  bindPet(root.querySelector(".pet-card"));
  bindSignals(root.querySelector(".signal-card"));
}
