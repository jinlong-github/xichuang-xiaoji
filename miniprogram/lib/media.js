/* global wx */
const api = require("./transport");
let cache = new Map();
let jobs = [], active = 0;

function remove(filePath) {
  if (filePath && !filePath.startsWith("/assets/")) {
    wx.getFileSystemManager().unlink({ filePath, fail() {} });
  }
}
api.onReset(() => {
  for (const promise of cache.values()) promise.then(remove, () => {});
  cache = new Map();
});
function run() {
  while (active < 3 && jobs.length) {
    const job = jobs.shift();
    active++;
    job().finally(() => { active--; run(); });
  }
}
function image(asset, full = false) {
  if (asset.local) return Promise.resolve(asset.local);
  const path = full ? asset.url : (asset.thumbnail || asset.url);
  const scope = api.token();
  const key = scope + path;
  if (!cache.has(key)) {
    const promise = new Promise((resolve, reject) => {
      jobs.push(async () => {
        try {
          if (api.token() !== scope) throw Error("账号已变化。");
          resolve(await api.download(path));
        } catch (error) { cache.delete(key); reject(error); }
      });
      run();
    });
    cache.set(key, promise);
  }
  return cache.get(key);
}
module.exports = { image, remove };
