import { levelGoals, signalResting } from "./companion-model.js";
import { mountSharedChannel, sharedText, sharedStamp } from "./shared-channel.js";

import { companionMarkup } from "./companion-markup.js";

const petArt = `<img class="pet-photo" src="assets/pet-photo.webp" width="155" height="102"
  alt="虚构宠物糖糖" data-english-alt="Fictional cat Tangtang">`;
const careNames = { feed: ["喂了糖糖", "fed the cat"], pet: ["摸摸糖糖", "petted the cat"],
  play: ["陪糖糖玩", "played with the cat"] };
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
  const next = levelGoals[level - 1] ?? levelGoals.at(-1);
  const meter = host.querySelector("progress");
  meter.max = next;
  meter.value = Math.min(data?.count || 0, next);
  const last = host.querySelector("[data-pet-last]");
  const action = careNames[data?.last];
  sharedText(last, action ? data.by + " " + action[0] : "一起照顾这只糖糖吧。",
    action ? data.by + " " + action[1] : "Let's take care of our cat.");
  const resting = data && data.now < data.readyAt;
  for (const button of host.querySelectorAll("[data-care]")) {
    button.disabled = !meta.editable || meta.busy || resting;
  }
  setMessage(host, meta, resting ? ["糖糖正在休息…", "Tangtang is resting…"] :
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
  const resting = data && signalResting(data.sent, data.now);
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
