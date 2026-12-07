// A single timer drives all shared panels. Inactive tabs do no periodic work.
export function sharedRootsVisible(roots, doc) {
  return !doc.hidden && roots.some(root => root.isConnected && !root.closest("[hidden]"));
}

const browserTimers = { set: (fn, ms) => setInterval(fn, ms), clear: id => clearInterval(id) };

export function createSharedPoller(host, doc, timers = browserTimers) {
  const channels = new Set();
  let timer = null;
  const sync = force => { for (const channel of channels) channel.sync(force); };
  const stop = () => {
    if (timer != null) timers.clear(timer);
    timer = null;
  };
  const start = () => {
    if (channels.size && !doc.hidden && timer == null) {
      timer = timers.set(() => sync(false), 4000);
    }
  };
  const resume = () => { start(); sync(true); };
  host.addEventListener("access:changed", () => sync(true));
  host.addEventListener("focus", () => sync(true));
  host.addEventListener("journal:view", () => sync(true));
  host.addEventListener("journal:language", () => {
    for (const channel of channels) channel.render();
  });
  host.addEventListener("pageshow", resume);
  host.addEventListener("pagehide", stop);
  doc.addEventListener("visibilitychange", () => {
    if (doc.hidden) stop();
    else resume();
  });
  return {
    register(channel) {
      channels.add(channel);
      start();
      channel.sync(true);
      return () => {
        channels.delete(channel);
        if (!channels.size) stop();
      };
    }
  };
}
