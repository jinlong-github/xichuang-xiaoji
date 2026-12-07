import { lifeMarkup, lifeHomeMarkup } from "./life-markup.js";
import { mountPlanner } from "./planner.js";
import { mountMood } from "./mood-panel.js";
import { mountSharedChannel, sharedText } from "./shared-channel.js";
import { daysBetween, nextPlan } from "./life-model.js";

function paintHome(root, data, meta) {
  const title = root.querySelector("[data-life-next]");
  const countdown = root.querySelector("[data-life-countdown]");
  const next = meta.fresh && data ? nextPlan(data.items, data.today) : null;
  if (!next) {
    sharedText(title, meta.fresh ? "还没有下一项计划" : "正在同步计划…",
      meta.fresh ? "No upcoming plan yet" : "Syncing plans…");
    sharedText(countdown, "一起安排一个小约会吧", "Make a little plan together");
    return;
  }
  if (title.textContent !== next.title) title.textContent = next.title;
  const days = daysBetween(data.today, next.date);
  sharedText(countdown, next.date + " · " + (days ? "还有 " + days + " 天" : "就是今天"),
    next.date + " · " + (days ? "In " + days + (days === 1 ? " day" : " days") : "Today"));
}

export function mountLife(root) {
  if (root.dataset.mounted) return;
  root.dataset.mounted = "true";
  root.innerHTML = lifeMarkup;
  mountPlanner(root.querySelector(".life-planner"));
  mountMood(root.querySelector(".life-mood"));
}

export function mountLifeHome(home) {
  home.innerHTML = lifeHomeMarkup;
  mountSharedChannel({ root: home, path: "/api/room/plans", field: "plans", pollMs: 12000,
    render: (data, meta) => paintHome(home, data, meta) });
}
