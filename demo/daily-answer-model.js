import { questions } from "./together-data.js";

const dayMs = 86400000;
export const answerLimit = 600;

function problem(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

export function answerTopic(ritual, now) {
  const day = Math.floor((now + 28800000) / dayMs);
  const offset = ritual?.day === day ? ritual.question : 0;
  return { day, offset, prompt: questionAt(day, offset) };
}

export function questionAt(day, offset) {
  const index = ((day + offset) % questions.length + questions.length) % questions.length;
  return questions[index];
}

export function answerDate(day) {
  return new Date(day * dayMs).toISOString().slice(0, 10);
}

function ownAnswer(entries, offset) {
  return entries.find(entry => entry.offset === offset)?.text || "";
}

export function visibleAnswers(own, other, offset) {
  const text = ownAnswer(own, offset);
  const partner = ownAnswer(other, offset);
  return { own: text, other: text && partner ? partner : null, partnerAnswered: Boolean(partner) };
}

export function answerView(topic, own, other, pairVersion, ready, revision) {
  return { ...topic, ready, pairVersion, revision,
    ...visibleAnswers(ready ? own : [], ready ? other : [], topic.offset) };
}

export function changeAnswers(entries, input, topic) {
  if (input.day !== topic.day || input.offset !== topic.offset) {
    problem(409, "题目已变化，请同步后重试。");
  }
  if (!["set", "clear"].includes(input.action)) problem(400, "请选择有效的回答操作。");
  const next = entries.filter(entry => entry.offset !== topic.offset);
  if (input.action === "clear") return next;
  if (typeof input.text !== "string" || !input.text.trim() || input.text.length > answerLimit) {
    problem(400, "回答须为 1 至 600 字。");
  }
  return [...next, { offset: topic.offset, text: input.text.trim() }];
}

export function answerHistory(days, ownFor, otherFor) {
  return days.flatMap(day => {
    const own = ownFor(day);
    const other = otherFor(day);
    const offsets = [...new Set([...own, ...other].map(entry => entry.offset))]
      .sort((a, b) => a - b);
    return offsets.map(offset => ({ day, offset, prompt: questionAt(day, offset),
      ...visibleAnswers(own, other, offset) }));
  });
}

export function answerDays(day) {
  return Array.from({ length: 7 }, (_, i) => day - i);
}

export function answerMemory(topic, slot, english = false) {
  return { title: topic.prompt[english ? 1 : 0], date: answerDate(topic.day),
    [slot === "longlong" ? "mine" : "yours"]: topic.own };
}
