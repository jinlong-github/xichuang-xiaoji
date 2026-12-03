import { bodyJson, json, reject } from "./http.js";
import { requirePermissions } from "./grants.js";
import { sharedRecord, expectRevision, saveShared } from "./shared-room.js";
import { currentPair, samePair } from "./shared-room.js";

const kinds = ["feed", "pet", "play"];
const feelings = ["miss", "hug", "kiss", "goodnight"];
const dayMs = 86400000;

function petView(record) {
  const value = record.value || { count: 0, last: null, lastAt: 0, by: null };
  return { ...value, revision: record.revision, readyAt: value.lastAt + 15000,
    level: value.count >= 20 ? 4 : value.count >= 10 ? 3 : value.count >= 3 ? 2 : 1 };
}

export async function routePet(request, env, access) {
  const key = "room.pet";
  const record = await sharedRecord(env, access, key);
  if (request.method === "GET") return json({ pet: petView(record), now: Date.now() });
  if (request.method !== "PUT") reject(405, "不支持此操作。");
  requirePermissions(access, ["notesEdit"]);
  const input = await bodyJson(request, 4096);
  expectRevision(input, record);
  const now = Date.now();
  if (!kinds.includes(input.action)) reject(400, "请选择有效的照顾动作。");
  const previous = petView(record);
  if (now < previous.readyAt) reject(429, "小宠物正在休息，稍后再互动。");
  const value = { count: Math.min(previous.count + 1, 999999), last: input.action,
    lastAt: now, by: access.user.slot };
  const saved = await saveShared(request, env, access, { key, value, expected: record.revision });
  return json({ pet: petView(saved), now });
}

export function ritualDay(now = Date.now()) {
  return Math.floor((now + 28800000) / dayMs);
}

function ritualView(record, day) {
  const value = record.value?.day === day ? record.value : { day, question: 0, date: 0 };
  return { ...value, revision: record.revision };
}

export async function routeRitual(request, env, access) {
  const key = "room.ritual";
  const record = await sharedRecord(env, access, key);
  const day = ritualDay();
  const previous = ritualView(record, day);
  if (request.method === "GET") return json({ ritual: previous });
  if (request.method !== "PUT") reject(405, "不支持此操作。");
  requirePermissions(access, ["notesEdit"]);
  const input = await bodyJson(request, 4096);
  expectRevision(input, record);
  if (input.day !== day) reject(409, "日期已变化，请同步后重试。");
  if (!["question", "date"].includes(input.kind)) reject(400, "请选择有效的每日互动。");
  const value = { day, question: previous.question, date: previous.date };
  value[input.kind] = (value[input.kind] + 1) % 14;
  const saved = await saveShared(request, env, access, { key, value, expected: record.revision });
  return json({ ritual: ritualView(saved, day) });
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
  if (previous && sentAt < previous.sentAt + 8000) reject(429, "请稍后再发送心动信号。");
  const value = { pair: pair.ids, kind: input.kind, sentAt };
  const entry = { key: signalKey(pair.seat), value, expected: records.own.revision,
    permission: "notesCreate" };
  records.own = await saveShared(request, env, access, entry, pair);
  return json({ signal: signalState(records, pair) });
}
