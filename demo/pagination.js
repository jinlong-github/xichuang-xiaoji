export const memoryPageSize = 24;

export function memoryPage(items, requested = 0, size = memoryPageSize) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.max(0, Math.min(pages - 1, Math.trunc(requested) || 0));
  const start = page * size;
  return { items: items.slice(start, start + size), page, pages, start, total: items.length };
}

export function pagination(view, select) {
  const bar = document.createElement("nav");
  bar.className = "memory-pagination";
  bar.setAttribute("aria-label", "回忆分页");
  bar.dataset.englishLabel = "Memory pages";
  if (view.pages === 1) {
    bar.hidden = true;
    return bar;
  }
  const button = (label, en, step, disabled) => {
    const node = document.createElement("button");
    node.type = "button";
    node.className = "text-button";
    node.textContent = label;
    node.dataset.englishText = en;
    node.dataset.pageStep = String(step);
    node.disabled = disabled;
    node.addEventListener("click", () => select(view.page + step));
    return node;
  };
  const count = document.createElement("span");
  count.setAttribute("translate", "no");
  count.setAttribute("aria-live", "polite");
  count.textContent = (view.page + 1) + " / " + view.pages;
  bar.append(button("上一页", "Previous", -1, view.page === 0), count,
    button("下一页", "Next", 1, view.page + 1 >= view.pages));
  return bar;
}

export function replacePage(host, content, view, select) {
  const navigate = page => {
    select(page);
    // The viewport returns to the results, not the pager below them.
    const focus = host.querySelector('button:enabled');
    focus?.focus({ preventScroll: true });
    host.scrollIntoView?.({ block: "start", behavior: "instant" });
  };
  host.replaceChildren(content, pagination(view, navigate));
}
