export function lazyModule(load) {
  let pending;
  return () => {
    pending ||= Promise.resolve().then(load).catch(error => {
      pending = undefined;
      throw error;
    });
    return pending;
  };
}

const styles = new WeakMap();
const activating = new WeakSet();

export function featureStyle(name) {
  const link = document.querySelector('link[data-feature-style="' + name + '"]');
  if (!link || link.sheet) return Promise.resolve();
  if (styles.has(link)) return styles.get(link);
  const pending = new Promise((resolve, reject) => {
    const done = error => {
      link.removeEventListener("load", success);
      link.removeEventListener("error", failure);
      if (error) {
        styles.delete(link);
        link.removeAttribute("href");
        reject(error);
      } else resolve();
    };
    const success = () => done();
    const failure = () => done(Error("Styles unavailable"));
    link.addEventListener("load", success);
    link.addEventListener("error", failure);
    link.href = link.dataset.href;
  });
  styles.set(link, pending);
  return pending;
}

export function activateFeature(root, load, mount) {
  if (!root || root.closest("[hidden]") || activating.has(root)) return;
  activating.add(root);
  load().then(module => {
    if (!root.isConnected || root.closest("[hidden]")) return;
    root.querySelector(":scope > [data-feature-error]")?.remove();
    mount(module);
  }).catch(() => {
    if (!root.isConnected || root.closest("[hidden]")) return;
    if (root.querySelector(":scope > [data-feature-error]")) return;
    const retry = document.createElement("button");
    retry.type = "button";
    retry.dataset.featureError = "";
    retry.className = "button";
    retry.textContent = "加载失败，点击重试";
    retry.addEventListener("click", () => {
      retry.remove();
      activateFeature(root, load, mount);
    });
    root.append(retry);
  }).finally(() => activating.delete(root));
}
