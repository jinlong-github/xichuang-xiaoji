function chineseNumber(value) {
  const digits = "〇一二三四五六七八九";
  if (value < 10) return digits[value];
  const tens = Math.floor(value / 10);
  return (tens === 1 ? "" : digits[tens]) + "十" + (value % 10 ? digits[value % 10] : "");
}

export function plateDate(iso) {
  const [, month, day] = iso.split("-").map(Number);
  const label = chineseNumber(month) + "月" + chineseNumber(day);
  const time = document.createElement("time");
  time.textContent = label;
  time.dateTime = iso;
  const summary = document.createElement("summary");
  summary.setAttribute("aria-label", label + "，完整公历日期");
  summary.append(time);
  const fullDate = document.createElement("small");
  fullDate.textContent = iso;
  const details = document.createElement("details");
  details.className = "plate-date";
  details.append(summary, fullDate);
  return details;
}
