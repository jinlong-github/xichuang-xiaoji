import { canReadPrivate } from "./access.js";

function allowed(button) {
  return !button.hasAttribute("data-requires-private") || canReadPrivate();
}

function choices(root) {
  return [...root.querySelectorAll("[data-workspace-choice]")].filter(allowed);
}

function selectWorkspace(root, choice, focus = false) {
  const buttons = [...root.querySelectorAll("[data-workspace-choice]")];
  const available = buttons.filter(allowed);
  const target = available.find(button => button.dataset.workspaceChoice === choice) ||
    available[0];
  if (!target) return;
  const name = target.dataset.workspaceChoice;
  for (const button of buttons) {
    button.setAttribute("aria-selected", String(button === target));
    button.tabIndex = button === target ? 0 : -1;
  }
  for (const panel of root.querySelectorAll("[data-workspace-panel]")) {
    panel.hidden = panel.dataset.workspacePanel !== name;
  }
  if (focus) target.focus();
}

function choose(root, button, notify) {
  selectWorkspace(root, button.dataset.workspaceChoice, true);
  const name = root.dataset.workspace;
  if (location.hash.slice(1).split("?")[0] === name) {
    history.replaceState(null, "", location.pathname + location.search +
      "#" + name + "?tab=" + button.dataset.workspaceChoice);
  }
  notify();
}

function bindWorkspace(root, notify) {
  for (const button of root.querySelectorAll("[data-workspace-choice]")) {
    button.addEventListener("click", () => choose(root, button, notify));
    button.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const options = choices(root);
      const index = options.indexOf(button);
      const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 :
        (index + (event.key === "ArrowRight" ? 1 : -1) + options.length) % options.length;
      if (options[next]) choose(root, options[next], notify);
    });
  }
}

export function mountWorkspaces(notify) {
  const roots = [...document.querySelectorAll("[data-workspace]")];
  roots.forEach(root => bindWorkspace(root, notify));
  return () => {
    const [page, query] = location.hash.slice(1).split("?");
    for (const root of roots) {
      const current = root.querySelector('[data-workspace-choice][aria-selected="true"]');
      const requested = page === root.dataset.workspace ? new URLSearchParams(query).get("tab") :
        null;
      selectWorkspace(root, requested || current?.dataset.workspaceChoice);
    }
  };
}
