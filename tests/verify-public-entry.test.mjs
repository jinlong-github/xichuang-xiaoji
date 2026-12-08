import test from "node:test";
import assert from "node:assert/strict";
import { verifyPublicEntry } from "../scripts/verify-public-entry.mjs";

const source = "123abc".repeat(6) + "1234";
const assets = '<link rel="stylesheet" href="style-test.css">' +
  '<script type="module" src="site-test.js"></script>';

function target(markers, access = { authenticated: false, user: null, canReadPrivate: false }) {
  const calls = [];
  const deliver = (body, type) => new Response(body, { headers: {
    "Content-Type": type, "Cache-Control": "no-store" } });
  const fetcher = async url => {
    calls.push(url.pathname);
    if (url.pathname.endsWith("/")) return deliver("<html " + markers + ">" + assets +
      '<meta name="preview-source" content="' + source + '">' +
      '<meta content="connect-src \'none\'">', "text/html");
    if (url.pathname.endsWith(".js")) return deliver("console.log(1)", "application/javascript");
    if (url.pathname.endsWith(".css")) return deliver("body{}", "text/css");
    if (url.pathname.endsWith("version.json")) return deliver(JSON.stringify({ source,
      mode: "static-development-preview", storage: "browser-only" }), "application/json");
    return deliver(JSON.stringify(access), "application/json");
  };
  return { calls, fetcher };
}

test("preview smoke checks assets and matching manifest without calling account APIs", async () => {
  const { calls, fetcher } = target('data-static-preview="true" data-dev-preview="true"');
  const url = "https://public.example.test/repo/";
  assert.deepEqual(await verifyPublicEntry(url, "preview", source, fetcher),
    { mode: "preview", source });
  assert.deepEqual(calls, ["/repo/", "/repo/site-test.js", "/repo/style-test.css",
    "/repo/version.json"]);
  await assert.rejects(verifyPublicEntry(url, "preview", "wrong", fetcher), /Wrong preview source/);
  await assert.rejects(verifyPublicEntry(url, "account", undefined, fetcher), /Wrong entry/);
});

test("account smoke rejects an anonymous session with access to partner data", async () => {
  const url = "https://account.example.test/";
  const normal = target('data-account-release="true"');
  assert.deepEqual(await verifyPublicEntry(url, "account", undefined, normal.fetcher),
    { mode: "account", session: "anonymous-no-store" });
  const unsafe = target('data-account-release="true"',
    { authenticated: false, user: null, canReadPrivate: true });
  await assert.rejects(verifyPublicEntry(url, "account", undefined, unsafe.fetcher), /guest/);
});
