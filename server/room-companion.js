import { careKinds, feelings, signalResting } from "../demo/companion-model.js";
import { petView, nextPet } from "../demo/companion-model.js";
import { dayNumber, ritualView, nextRitual } from "../demo/together-data.js";
import { bodyJson, json, reject } from "./http.js";
import { requirePermissions } from "./grants.js";
import { sharedRecord, expectRevision, saveShared } from "./shared-room.js";
import { currentPair, samePair } from "./shared-room.js";

export async function routePet(request, env, access) {
  const key = "room.pet";
  const record = await sharedRecord(env, access, key);
  const previous = petView(record.value, record.revision);
  if (request.method === "GET") return json({ pet: previous, now: Date.now() });
  if (request.method !== "PUT") reject(405, "不支持此操作。");
  requirePermissions(access, ["notesEdit"]);
  const input = await bodyJson(request, 4096);
  expectRevision(input, record);
  const now = Date.now();
  if (!careKinds.includes(input.action)) reject(400, "请选择有效的照顾动作。");
  if (now < previous.readyAt) reject(429, "小宠物正在休息，稍后再互动。");
  const value = nextPet(previous, input.action, access.user.slot, now);
  const saved = await saveShared(request, env, access, { key, value, expected: record.revision });
  return json({ pet: petView(saved.value, saved.revision), now });
}

export async function routeRitual(request, env, access) {
  const key = "room.ritual";
  const record = await sharedRecord(env, access, key);
  const day = dayNumber();
  const previous = ritualView(record.value, day, record.revision);
  if (request.method === "GET") return json({ ritual: previous });
  if (request.method !== "PUT") reject(405, "不支持此操作。");
  requirePermissions(access, ["notesEdit"]);
  const input = await bodyJson(request, 4096);
  expectRevision(input, record);
  if (input.day !== day) reject(409, "日期已变化，请同步后重试。");
  const value = nextRitual(previous, input.kind);
  if (!value) reject(400, "请选择有效的每日互动。");
  const saved = await saveShared(request, env, access, { key, value, expected: record.revision });
  return json({ ritual: ritualView(saved.value, day, saved.revision) });
}

function signalKey(seat) { return "room.signal." + seat; }

function signalView(record, pair) {
  if (!samePair(record.value, pair)) return null;
  const { kind, sentAt } = record.value;
  return { kind, sentAt };
}

async function signals(env, access, pair) {
  const records = await Promise.all([0, 1].map(seat => sharedRecord(env, access, signalKey(seat))));
  return { own: records[pair.seat], other: records[1 - pair.seat] };
}

function signalState(records, pair) {
  return { ready: pair.ready, sent: signalView(records.own, pair),
    received: signalView(records.other, pair), revision: records.own.revision, now: Date.now() };
}

export async function routeSignal(request, env, access) {
  const pair = await currentPair(env, access);
  const records = await signals(env, access, pair);
  if (request.method === "GET") return json({ signal: signalState(records, pair) });
  if (request.method !== "PUT") reject(405, "不支持此操作。");
  requirePermissions(access, ["notesCreate"]);
  if (!pair.ready) reject(409, "对方尚未绑定或已停用账号。");
  const input = await bodyJson(request, 4096);
  expectRevision(input, records.own);
  if (!feelings.includes(input.kind)) reject(400, "请选择有效的心动信号。");
  const sentAt = Date.now();
  const previous = signalView(records.own, pair);
  if (signalResting(previous, sentAt)) reject(429, "请稍后再发送心动信号。");
  const value = { pair: pair.ids, kind: input.kind, sentAt };
  const entry = { key: signalKey(pair.seat), value, expected: records.own.revision,
    permission: "notesCreate" };
  records.own = await saveShared(request, env, access, entry, pair);
  return json({ signal: signalState(records, pair) });
}
