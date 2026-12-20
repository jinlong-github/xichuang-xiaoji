import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../miniprogram/", import.meta.url));
function assign(object, key, value) {
  const parts = key.replaceAll("[", ".").replaceAll("]", "").split(".");
  let current = object;
  for (const part of parts.slice(0, -1)) current = current[part];
  current[parts.at(-1)] = value;
}
export function harness({ connected = false, wx = {}, overrides = {}, runtime = {} } = {}) {
  const storage = new Map(), modules = new Map();
  let page;
  const api = { getStorageSync: key => storage.get(key),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: key => storage.delete(key),
    getStorageInfoSync: () => ({ keys: [...storage.keys()] }),
    getFileSystemManager: () => ({ unlink() {} }),
    showModal: ({ success }) => success({ confirm: true }),
    showToast() {}, navigateTo() {}, redirectTo() {}, navigateBack() {}, switchTab() {},
    ...wx };
  function load(relative) {
    let filename = path.resolve(root, relative);
    if (!path.extname(filename)) filename += ".js";
    const key = path.relative(root, filename).replaceAll("\\", "/");
    if (key === "config.js") return { apiOrigin: connected ? "https://journal.example" : "" };
    if (Object.hasOwn(overrides, key)) return overrides[key];
    if (modules.has(filename)) return modules.get(filename).exports;
    const module = { exports: {} };
    modules.set(filename, module);
    const context = { module, exports: module.exports, wx: api,
      Page: definition => { page = definition; }, App() {}, Component() {},
      console, setTimeout, clearTimeout, URLSearchParams, Uint8Array, ArrayBuffer, ...runtime };
    context.require = request => load(path.relative(root, path.resolve(path.dirname(filename),
      request)));
    vm.runInNewContext(fs.readFileSync(filename, "utf8"), context, { filename });
    return module.exports;
  }
  function open(name) {
    load("pages/" + name + "/index.js");
    const instance = { ...page, data: structuredClone(page.data),
      setData(patch) {
        for (const [key, value] of Object.entries(patch)) assign(this.data, key, value);
      } };
    return instance;
  }
  return { load, open, wx: api, storage };
}
