import { bodyJson, json, reject, statement, validateDomain } from "./http.js";
import { requirePermissions } from "./grants.js";
import { currentPair, samePair, sharedRecord, expectRevision, saveShared } from "./shared-room.js";
import { enabledUser, subjectHash } from "./room-records.js";
import { answerTopic, answerView, changeAnswers } from "../demo/daily-answer-model.js";
import { answerDays, answerHistory } from "../demo/daily-answer-model.js";

function key(version, day, seat) {
  return "room.answer." + version + "." + day + "." + seat;
}

async function pairState(env, access) {
  const pair = await currentPair(env, access);
  const version = pair.ready ? await subjectHash(pair.ids.join(":")) : null;
  return { pair, version };
}

async function recheck(env, access, pair) {
  const latest = await currentPair(env, access);
  if (pair.ready !== latest.ready || (pair.ready && !samePair({ pair: pair.ids }, latest))) {
    reject(409, "成员身份已变化，请同步后重试。");
  }
}

async function currentState(env, access) {
  const { pair, version } = await pairState(env, access);
  const ritual = await sharedRecord(env, access, "room.ritual");
  const topic = answerTopic(ritual.value, Date.now());
  if (!pair.ready) return { pair, version, topic, own: { revision: null }, other: {} };
  const [own, other] = await Promise.all([pair.seat, 1 - pair.seat].map(seat =>
    sharedRecord(env, access, key(version, topic.day, seat))));
  await recheck(env, access, pair);
  return { pair, version, topic, own, other };
}

function view(state) {
  return answerView(state.topic, state.own.value?.entries || [], state.other.value?.entries || [],
    state.version, state.pair.ready, state.own.revision);
}

export async function routeAnswers(request, env, access) {
  const state = await currentState(env, access);
  if (request.method === "GET") return json({ answer: view(state) });
  if (request.method !== "PUT") reject(405, "不支持此操作。");
  requirePermissions(access, ["notesEdit"]);
  const { pair, version, own, topic } = state;
  if (!pair.ready) reject(409, "对方尚未绑定或已停用账号。");
  const input = await bodyJson(request, 4096);
  expectRevision(input, own);
  if (input.pairVersion !== version) reject(409, "成员身份已变化，请同步后重试。");
  // Each day and question is explicit; a concurrent topic change cannot relabel an answer.
  const entries = validateDomain(() => changeAnswers(own.value?.entries || [], input, topic));
  state.own = await saveShared(request, env, access, {
    key: key(version, topic.day, pair.seat), value: { entries }, expected: own.revision
  }, pair);
  return json({ answer: view(state) });
}

export async function routeAnswerHistory(request, env, access) {
  if (request.method !== "GET") reject(405, "不支持此操作。");
  const { pair, version } = await pairState(env, access);
  if (!pair.ready) return json({ history: [], pairVersion: null });
  const days = answerDays(answerTopic(null, Date.now()).day);
  const keys = days.flatMap(day => [0, 1].map(seat => key(version, day, seat)));
  const sql = "SELECT key,value_json FROM access_settings WHERE key IN (" +
    keys.map(() => "?").join(",") + ") AND " + enabledUser;
  const rows = await statement(env.DB, sql, ...keys, access.user.id).all();
  await recheck(env, access, pair);
  const values = new Map(rows.results.map(row => [row.key, JSON.parse(row.value_json).entries]));
  const entries = (day, seat) => values.get(key(version, day, seat)) || [];
  return json({ history: answerHistory(days, day => entries(day, pair.seat),
    day => entries(day, 1 - pair.seat)), pairVersion: version });
}
