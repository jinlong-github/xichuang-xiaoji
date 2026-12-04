import { fail, expectPreview, touch } from "./preview-records.js";
import { changePlans, planView, changeMood, moodView } from "./life-model.js";
import { beijingDay } from "./story-time.js";

function revisionCheck(input, record) {
  if (!Object.hasOwn(input, "revision")) fail(400, "缺少有效版本，请刷新后重试。");
  expectPreview(input.revision, record);
}

export function previewPlans(data, method, input, slot, now) {
  const old = data.plans || { value: { items: [] }, revision: null };
  if (method === "GET") return { plans: planView(old, now) };
  if (method !== "PUT") fail(405, "开发预览不支持此操作。");
  revisionCheck(input, old);
  const items = changePlans(old.value.items, input, slot, now, crypto.randomUUID());
  data.plans = touch({ value: { items } }, now);
  return { plans: planView(data.plans, now) };
}

export function previewMood(data, method, input, slot, now) {
  const seat = slot === "longlong" ? 0 : 1;
  const records = data.moods || [null, null];
  const own = records[seat] || { entries: [], revision: null };
  const other = records[1 - seat]?.entries || [];
  const today = beijingDay(new Date(now));
  const pairVersion = "preview-pair";
  if (method === "GET") {
    return { mood: moodView(own.entries, other, today, true, own.revision, pairVersion) };
  }
  if (method !== "PUT") fail(405, "开发预览不支持此操作。");
  revisionCheck(input, own);
  if (input.pairVersion !== pairVersion) fail(409, "成员身份已变化，请同步后重试。");
  const entries = changeMood(own.entries, input, today);
  records[seat] = touch({ entries }, now);
  data.moods = records;
  return { mood: moodView(entries, other, today, true, records[seat].revision, pairVersion) };
}
