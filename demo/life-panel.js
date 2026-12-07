import { lifeMarkup } from "./life-markup.js";
import { mountPlanner } from "./planner.js";
import { mountMood } from "./mood-panel.js";

const panels = new WeakMap();

export function mountLife(root, writeMemory) {
  if (panels.has(root)) return panels.get(root);
  root.dataset.mounted = "true";
  root.innerHTML = lifeMarkup;
  const offer = mountPlanner(root.querySelector(".life-planner"), writeMemory);
  mountMood(root.querySelector(".life-mood"));
  panels.set(root, offer);
  return offer;
}

