const { encounterAt } = require("./shared/participants");
const clockStart = Date.parse(encounterAt);

function elapsed(now = Date.now()) {
  const seconds = Math.max(0, Math.floor((now - clockStart) / 1000));
  return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60, seconds % 60].map((value, index) => ({
    name: ["天", "小时", "分钟", "秒"][index], value: String(value).padStart(2, "0")
  }));
}

function months(rows) {
  const grouped = new Map();
  for (const note of rows) {
    const month = note.date?.match(/^(\d{4})-(\d{2})/) || [];
    const key = month[0] || "undated";
    if (!grouped.has(key)) grouped.set(key, { key,
      label: month.length ? month[1] + " 年 " + Number(month[2]) + " 月" : "日期未记",
      notes: [] });
    grouped.get(key).notes.push(note);
  }
  return Array.from(grouped.values());
}
function dashboard(rows) {
  return { covers: rows.filter(note => note.assets?.length).slice(0, 4),
    recent: rows.slice(0, 3).reverse(), months: months(rows) };
}
module.exports = { elapsed, dashboard, startLabel: encounterAt.slice(0, 16).replace("T", " ") };
