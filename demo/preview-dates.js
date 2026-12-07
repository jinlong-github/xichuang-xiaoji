import { fail, expectPreview, touch } from "./preview-records.js";
import { changeDates, dateView } from "./date-model.js";

export function previewDates(data, method, input, now) {
  const old = data.dates || { value: { items: [] }, revision: null };
  if (method === "GET") return { dates: dateView(old, now) };
  if (method !== "PUT") fail(405, "开发预览不支持此操作。");
  if (!Object.hasOwn(input, "revision")) fail(400, "缺少有效版本，请刷新后重试。");
  expectPreview(input.revision, old);
  const items = changeDates(old.value.items, input, crypto.randomUUID());
  data.dates = touch({ value: { items } }, now);
  return { dates: dateView(data.dates, now) };
}
