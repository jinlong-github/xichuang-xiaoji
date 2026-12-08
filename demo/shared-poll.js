// A single timer drives all shared panels. Inactive tabs do no periodic work.
export function sharedRootsVisible(roots, doc) {
  return !doc.hidden && roots.some(root => root.isConnected && !root.closest("[hidden]"));
}

const browserTimers = { set: (fn, ms) => setInterval(fn, ms), clear: id => clearInterval(id) };

export function createSharedPoller(host, doc, timers = browserTimers) {
  const channels = new Set();
  let timer = null, interval = 0, elapsed = 0, suspended = false;
  const sync = force => { for (const channel of channels) channel.sync(force); };
  const stop = () => {
    if (timer != null) timers.clear(timer);
    timer = null;
  };
  const tick = step => {
    elapsed += step;
    if (elapsed >= 4000) { elapsed %= 4000; sync(false); }
    else for (const channel of channels) {
      if (channel.fast?.()) channel.sync(false);
    }
    refresh();
  };
  const refresh = () => {
    const next = [...channels].some(channel => channel.fast?.()) ? 1000 : 4000;
    if (doc.hidden || suspended || !channels.size) { stop(); return; }
    if (timer != null && interval === next) return;
    stop();
    interval = next;
    timer = timers.set(() => tick(next), next);
  };
  const syncNow = () => { sync(true); refresh(); };
  host.addEventListener("access:changed", syncNow);
  host.addEventListener("focus", syncNow);
  host.addEventListener("online", syncNow);
  host.addEventListener("journal:view", syncNow);
  host.addEventListener("journal:language", () => {
    for (const channel of channels) channel.render();
  });
  host.addEventListener("pageshow", () => { suspended = false; syncNow(); });
  host.addEventListener("pagehide", () => { suspended = true; stop(); });
  doc.addEventListener("visibilitychange", () => { if (doc.hidden) stop(); else syncNow(); });
  return {
    refresh,
    register(channel) {
      channels.add(channel);
      channel.sync(true);
      refresh();
      return () => { channels.delete(channel); refresh(); };
    }
  };
}
