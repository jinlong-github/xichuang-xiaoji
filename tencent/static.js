import { readFile, readdir, stat } from "node:fs/promises";
import { extname } from "node:path";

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

function staticHeaders(type, info) {
  const policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; " +
    "frame-ancestors 'none'; form-action 'self'";
  return { "Content-Type": type + (type.startsWith("image/") ? "" : "; charset=utf-8"),
    "Content-Security-Policy": policy, "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-cache", "Referrer-Policy": "no-referrer",
    ETag: 'W/"' + info.size.toString(16) + "-" + info.mtimeMs.toString(16) + '"',
    "Content-Length": String(info.size) };
}

function notModified(value, tag) {
  return value === "*" || Boolean(value?.split(",").some(candidate =>
    candidate.trim().replace(/^W\//, "") === tag.replace(/^W\//, "")));
}

async function serveFile(file, method, requestHeaders) {
  const info = await stat(file);
  const headers = staticHeaders(types[extname(file.pathname)], info);
  if (notModified(requestHeaders?.get("If-None-Match"), headers.ETag)) {
    delete headers["Content-Length"];
    return new Response(null, { status: 304, headers });
  }
  return new Response(method === "HEAD" ? null : await readFile(file), { headers });
}

export async function staticSite() {
  const files = new Map();
  await collect(new URL("../demo/", import.meta.url), "/", files);
  await collect(new URL("./public/", import.meta.url), "/", files);
  files.set("/", files.get("/index.html"));
  return async (path, method, headers) => {
    if (!["GET", "HEAD"].includes(method) || !files.has(path)) {
      return new Response(null, { status: 404 });
    }
    return serveFile(files.get(path), method, headers);
  };
}
