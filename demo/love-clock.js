// Use the shared encounter timestamp and elapsed seconds, never local calendar dates.
export function elapsedTogether(start, now = Date.now()) {
  const origin = typeof start === "number" ? start : Date.parse(start);
  if (!Number.isFinite(origin) || !Number.isFinite(now)) return null;
  const total = Math.max(0, Math.floor((now - origin) / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor(total / 3600) % 24,
    minutes: Math.floor(total / 60) % 60,
    seconds: total % 60
  };
}

function paintClock(cells, start) {
  const elapsed = elapsedTogether(start);
  for (const [unit, cell] of Object.entries(cells)) {
    const value = elapsed?.[unit];
    const next = value === undefined ? "—" : String(value).padStart(unit === "days" ? 1 : 2, "0");
    if (cell.textContent !== next) cell.textContent = next;
  }
}

const mounted = new WeakMap();

export function mountLoveClock(host, start) {
  if (!host) return;
  if (mounted.has(host)) return mounted.get(host);
  const cells = Object.fromEntries([...host.querySelectorAll("[data-elapsed]")]
    .map(cell => [cell.dataset.elapsed, cell]));
  const home = host.closest("[data-page]");
  const events = new AbortController();
  const options = { signal: events.signal };
  let timer = null;
  let inViewport = typeof IntersectionObserver !== "function";
  const stop = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
  };
  const tick = () => paintClock(cells, start);
  const sync = () => {
    const visible = inViewport && !document.hidden && !home?.hidden &&
      document.documentElement.dataset.introActive !== "true";
    if (!visible) return stop();
    tick();
    if (timer === null) timer = setInterval(tick, 1000);
  };
  const viewport = typeof IntersectionObserver === "function" ?
    new IntersectionObserver(([entry]) => {
      inViewport = entry.isIntersecting;
      sync();
    }) : null;
  viewport?.observe(host);
  const observer = typeof MutationObserver === "function" && home ?
    new MutationObserver(sync) : null;
  observer?.observe(home, { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("visibilitychange", sync, options);
  window.addEventListener("journal:entrance", sync, options);
  window.addEventListener("pagehide", stop, options);
  window.addEventListener("pageshow", sync, options);
  const dispose = () => {
    stop();
    events.abort();
    observer?.disconnect();
    viewport?.disconnect();
    mounted.delete(host);
  };
  mounted.set(host, dispose);
  sync();
  return dispose;
}
