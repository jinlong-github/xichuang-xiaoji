import { bodyJson, json, reject } from "./http.js";
import { requirePermissions } from "./grants.js";
import { currentPair, samePair, sharedRecord, expectRevision, saveShared } from "./shared-room.js";
import { subjectHash } from "./room-records.js";
import { changePlans, planPermission, planView, changeMood, moodView } from "../demo/life-model.js";
import { beijingDay } from "../demo/story-time.js";

function validate(action) {
  try { return action(); }
  catch (error) {
    if ([400, 409].includes(error.status)) reject(error.status, error.message);
    throw error;
  }
}

export async function routePlans(request, env, access) {
  const key = "room.plans";
  if (request.method === "GET") {
    return json({ plans: planView(await sharedRecord(env, access, key)) });
  }
  if (request.method !== "PUT") reject(405, "不支持此操作。");
  const input = await bodyJson(request, 4096);
  const permission = validate(() => planPermission(input.action));
  requirePermissions(access, [permission]);
  const record = await sharedRecord(env, access, key);
  expectRevision(input, record);
  const items = validate(() => changePlans(record.value?.items || [], input, access.user.slot,
    Date.now(), crypto.randomUUID()));
  const saved = await saveShared(request, env, access, {
    key, value: { items }, expected: record.revision, permission
  });
  return json({ plans: planView(saved) });
}

function moodKey(seat) { return "room.mood." + seat; }

function entries(record, pair) {
  return samePair(record.value, pair) ? record.value.entries || [] : [];
}

async function readMoods(env, access) {
  const pair = await currentPair(env, access);
  const [own, other] = await Promise.all([pair.seat, 1 - pair.seat].map(seat =>
    sharedRecord(env, access, moodKey(seat))));
  const latest = await currentPair(env, access);
  if (pair.ready !== latest.ready || (pair.ready && !samePair({ pair: pair.ids }, latest))) {
    reject(409, "成员身份已变化，请同步后重试。");
  }
  const pairVersion = pair.ready ? await subjectHash(pair.ids.join(":")) : null;
  return { pair, own, other, pairVersion };
}

function moodState(state, today) {
  const { pair, own, other, pairVersion } = state;
  return moodView(entries(own, pair), entries(other, pair), today, pair.ready,
    own.revision, pairVersion);
}

export async function routeMood(request, env, access) {
  const state = await readMoods(env, access);
  const today = beijingDay();
  if (request.method === "GET") return json({ mood: moodState(state, today) });
  if (request.method !== "PUT") reject(405, "不支持此操作。");
  requirePermissions(access, ["notesEdit"]);
  const { pair, own, pairVersion } = state;
  if (!pair.ready) reject(409, "对方尚未绑定或已停用账号。");
  const input = await bodyJson(request, 4096);
  expectRevision(input, own);
  if (input.pairVersion !== pairVersion) reject(409, "成员身份已变化，请同步后重试。");
  const next = validate(() => changeMood(entries(own, pair), input, today));
  state.own = await saveShared(request, env, access, {
    key: moodKey(pair.seat), value: { pair: pair.ids, entries: next },
    expected: own.revision
  }, pair);
  return json({ mood: moodState(state, today) });
}
