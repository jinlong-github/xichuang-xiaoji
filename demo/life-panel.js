import { lifeMarkup } from "./life-markup.js";
import { mountPlanner } from "./planner.js";
import { mountMood } from "./mood-panel.js";

export function mountLife(root) {
  if (root.dataset.mounted) return;
  root.dataset.mounted = "true";
  root.innerHTML = lifeMarkup;
  mountPlanner(root.querySelector(".life-planner"));
  mountMood(root.querySelector(".life-mood"));
}

