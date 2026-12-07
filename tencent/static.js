import { readFile, readdir, stat } from "node:fs/promises";
import { extname } from "node:path";
import { createHash } from "node:crypto";

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
  ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

async function collect(root, prefix, files) {
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const key = prefix + entry.name;
    if (entry.isDirectory()) await collect(new URL(entry.name + "/", root), key + "/", files);
    if (entry.isFile() && types[extname(key)]) files.set(key, new URL(entry.name, root));
  }
}

function staticHeaders(type, asset) {
  const policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; " +
    "frame-ancestors 'none'; form-action 'self'";
  return { "Content-Type": type + (type.startsWith("image/") ? "" : "; charset=utf-8"),
    "Content-Security-Policy": policy, "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-cache", "Referrer-Policy": "no-referrer",
    ETag: asset.tag, "Content-Length": String(asset.bytes.length) };
}

function notModified(value, tag) {
  return value === "*" || Boolean(value?.split(",").some(candidate =>
    candidate.trim().replace(/^W\//, "") === tag.replace(/^W\//, "")));
}

// Lazy public asset cache: bounded by bytes and validated against file metadata.
export function createAssetCache(limit = 8 * 1024 * 1024) {
  const cache = new Map();
  let total = 0;
  function forget(key) {
    if (!cache.has(key)) return;
    total -= cache.get(key).bytes.length;
    cache.delete(key);
  }
  function remember(key, entry) {
    forget(key);
    if (entry.bytes.length > limit) return;
    while (total + entry.bytes.length > limit) forget(cache.keys().next().value);
    cache.set(key, entry);
    total += entry.bytes.length;
  }
  return async file => {
    const key = file.href;
    const info = await stat(file);
    const stamp = [info.size, info.mtimeMs, info.ctimeMs, info.ino].join(":");
    const old = cache.get(key);
    if (old?.stamp === stamp) {
      remember(key, old);
      return old;
    }
    const bytes = await readFile(file);
    const tag = '"' + createHash("sha256").update(bytes).digest("hex") + '"';
    const asset = { stamp, bytes, tag };
    remember(key, asset);
    return asset;
  };
}

async function serveFile(file, method, requestHeaders, readAsset) {
  const asset = await readAsset(file);
  const headers = staticHeaders(types[extname(file.pathname)], asset);
  if (/(?:site|boot|style|game|chunk)-[\w-]{8,}\.(?:js|css)$/.test(file.pathname)) {
    headers["Cache-Control"] = "public, max-age=31536000, immutable";
  }
  if (notModified(requestHeaders?.get("If-None-Match"), headers.ETag)) {
    delete headers["Content-Length"];
    return new Response(null, { status: 304, headers });
  }
  return new Response(method === "HEAD" ? null : asset.bytes, { headers });
}

export async function staticSite(root = new URL("../demo/", import.meta.url)) {
  const files = new Map();
  await collect(root, "/", files);
  await collect(new URL("./public/", import.meta.url), "/", files);
  files.set("/", files.get("/index.html"));
  const readAsset = createAssetCache();
  return async (path, method, headers) => {
    if (!["GET", "HEAD"].includes(method) || !files.has(path)) {
      return new Response(null, { status: 404 });
    }
    return serveFile(files.get(path), method, headers, readAsset);
  };
}
