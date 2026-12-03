function chineseNumber(value) {
  const digits = "〇一二三四五六七八九";
  if (value < 10) return digits[value];
  const tens = Math.floor(value / 10);
  return (tens === 1 ? "" : digits[tens]) + "十" + (value % 10 ? digits[value % 10] : "");
}

export function memoryDate(note, separator = "-") {
  const date = note.date.replaceAll("-", separator);
  return date + (note.time ? " " + note.time + " · 北京时间" : "");
}

export function plateDate(iso, clock = "") {
  const [, month, day] = iso.split("-").map(Number);
  const label = chineseNumber(month) + "月" + chineseNumber(day) + (clock ? " " + clock : "");
  const time = document.createElement("time");
  const formatter = new Intl.DateTimeFormat("en", { month: "short", day: "numeric",
    timeZone: "UTC" });
  time.dataset.englishText = formatter.format(new Date(iso + "T00:00:00Z")) +
    (clock ? " " + clock : "");
  time.textContent = label;
  time.dateTime = clock ? iso + "T" + clock + ":00+08:00" : iso;
  const summary = document.createElement("summary");
  summary.setAttribute("aria-label", label + "，完整公历日期");
  summary.dataset.englishLabel = time.dataset.englishText + ", show full date";
  summary.append(time);
  const fullDate = document.createElement("small");
  fullDate.textContent = memoryDate({date: iso, time: clock});
  const details = document.createElement("details");
  details.className = "plate-date";
  details.append(summary, fullDate);
  return details;
}
