import { pathToFileURL } from "node:url";

function check(condition, message) {
  if (!condition) throw Error(message);
}

async function read(fetcher, url, type) {
  const response = await fetcher(url, { signal: AbortSignal.timeout(10000), redirect: "error",
    cache: "no-store", credentials: "omit" });
  check(response.ok, url.pathname + " returned HTTP " + response.status);
  check(response.headers.get("content-type")?.includes(type), url.pathname + " has invalid MIME");
  return response;
}

async function confirmAssets(fetcher, url, html) {
  const script = html.match(/<script type="module" src="([^"]+)"/)?.[1];
  const style = html.match(/<link rel="stylesheet" href="([^"]+)"/)?.[1];
  for (const [path, type] of [[script, "javascript"], [style, "text/css"]]) {
    check(path && !path.includes("\\"), "Missing or invalid bundled asset");
    const asset = new URL(path, url);
    check(asset.origin === url.origin, "Bundled asset must be same-origin");
    const response = await read(fetcher, asset, type);
    await response.body?.cancel();
  }
}

async function verifyAccount(fetcher, url) {
  const response = await read(fetcher, new URL("/api/session", url), "application/json");
  const access = await response.json();
  check(response.headers.get("cache-control")?.includes("no-store"),
    "Guest session must not cache");
  check(access.authenticated === false && access.user === null && access.canReadPrivate === false,
    "Anonymous request was not served as an unprivileged guest");
  return { mode: "account", session: "anonymous-no-store" };
}

async function verifyPreview(fetcher, url, html, expectedSource) {
  check(html.includes("connect-src 'none'"), "Preview is not isolated from network APIs");
  const response = await read(fetcher, new URL("version.json", url), "application/json");
  const version = await response.json();
  check(version.mode === "static-development-preview" && version.storage === "browser-only" &&
    /^[a-f0-9]{40}$/.test(version.source), "Preview version manifest is missing or invalid");
  check(html.includes('name="preview-source" content="' + version.source + '"'),
    "Preview HTML and version manifest differ");
  check(!expectedSource || version.source === expectedSource, "Wrong preview source commit");
  return { mode: "preview", source: version.source };
}

export async function verifyPublicEntry(rawUrl, mode, expectedSource, fetcher = fetch) {
  check(["preview", "account"].includes(mode), "Choose preview or account mode");
  const url = new URL(rawUrl);
  check(url.protocol === "https:" && !url.username && !url.password &&
    url.pathname.endsWith("/") && !url.search && !url.hash, "Use the plain HTTPS entry URL");
  const response = await read(fetcher, url, "text/html");
  const html = await response.text();
  const entry = html.match(/<html[\s\S]*?>/)?.[0] || "";
  const account = entry.includes('data-account-release="true"');
  const preview = entry.includes('data-static-preview="true"');
  check(mode === "account" ? account && !preview && !entry.includes("data-dev-preview") :
    preview && !account, "Wrong entry: expected " + mode + " build marker");
  await confirmAssets(fetcher, url, html);
  return mode === "account" ? verifyAccount(fetcher, url) :
    verifyPreview(fetcher, url, html, expectedSource);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , url, mode, expected] = process.argv;
  try { console.log(JSON.stringify(await verifyPublicEntry(url, mode, expected))); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
