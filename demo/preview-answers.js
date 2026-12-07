import { fail, expectPreview, touch } from "./preview-records.js";
import { answerTopic, answerView, changeAnswers } from "./daily-answer-model.js";
import { answerDays, answerHistory } from "./daily-answer-model.js";

const pairVersion = "preview-pair";
function record(data, day, seat) {
  return data.answers?.[day]?.[seat] || { entries: [], revision: null };
}

export function previewAnswers(data, method, input, slot, now) {
  const topic = answerTopic(data.ritual, now);
  const seat = slot === "longlong" ? 0 : 1;
  let own = record(data, topic.day, seat);
  const other = record(data, topic.day, 1 - seat);
  if (method === "PUT") {
    if (!Object.hasOwn(input, "revision")) fail(400, "缺少有效版本，请刷新后重试。");
    expectPreview(input.revision, own);
    if (input.pairVersion !== pairVersion) fail(409, "成员身份已变化，请同步后重试。");
    own = touch({ entries: changeAnswers(own.entries, input, topic) }, now);
    data.answers ||= {};
    data.answers[topic.day] ||= [null, null];
    data.answers[topic.day][seat] = own;
  } else if (method !== "GET") fail(405, "开发预览不支持此操作。");
  return { answer: answerView(topic, own.entries, other.entries, pairVersion, true, own.revision) };
}

export function previewAnswerHistory(data, method, slot, now) {
  if (method !== "GET") fail(405, "开发预览不支持此操作。");
  const seat = slot === "longlong" ? 0 : 1;
  const days = answerDays(answerTopic(null, now).day);
  return { history: answerHistory(days, day => record(data, day, seat).entries,
    day => record(data, day, 1 - seat).entries), pairVersion };
}
