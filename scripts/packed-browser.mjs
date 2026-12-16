import { checkArcade } from "./arcade-browser.mjs";
import assert from "node:assert/strict";
import { checkPlanetGestures } from "./planet-gesture-browser.mjs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { checkPackedData } from "./packed-data-browser.mjs";
import { checkCoupleWorkflows } from "./couple-workflow-browser.mjs";
import { checkMailbox } from "./mail-browser.mjs";
import { checkGallery } from "./gallery-browser.mjs";
import { checkDeskReturn } from "./desk-return-browser.mjs";
import { checkRouteEntries } from "./route-entry-browser.mjs";
import { checkEnlargedHeader } from "./header-browser.mjs";
import { checkAnniversaryCard } from "./anniversary-browser.mjs";
import { checkRoseStyle } from "./rose-browser.mjs";
import { checkCompactTimelineFilters } from "./visual-browser.mjs";

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg" };
const release = resolve(process.argv[2]);
const raw = fileURLToPath(new URL("../demo/", import.meta.url));

async function serve(request, response) {
  const path = new URL(request.url, "http://localhost").pathname;
  const folder = path.startsWith("/raw/") ? raw : release;
  const relative = folder === raw ? path.slice(5) : path.slice(1);
  const file = resolve(folder, relative || "index.html");
  if (!file.startsWith(resolve(folder) + sep) || !types[extname(file)]) {
    response.writeHead(404).end(); return;
  }
  try {
    const bytes = await readFile(file);
    response.writeHead(200, { "Content-Type": types[extname(file)] });
    response.end(bytes);
  } catch { response.writeHead(404).end(); }
}

async function profile(browser, url, packed) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [], paths = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => paths.push(new URL(request.url()).pathname));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false, latency: 150, downloadThroughput: 200 * 1024,
    uploadThroughput: 100 * 1024, connectionType: "cellular3g"
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  try {
    const start = Date.now();
    await page.goto(url + "#account", { timeout: 45000 });
    await page.locator('html[data-auth="member"] .preview-settings').waitFor({ timeout: 45000 });
    const elapsed = Date.now() - start;
    const resources = await page.evaluate(() => performance.getEntriesByType("resource")
      .map(item => ({ name: item.name, bytes: item.transferSize })));
    const report = { ms: elapsed, requests: paths.length,
      code: paths.filter(path => /\.(?:js|css)$/.test(path)).length,
      bytes: resources.reduce((sum, item) => sum + item.bytes, 0) };
    assert.ok(!paths.some(path => path.includes("entrance-cinematic.")));
    if (packed) {
      const portraitPath = "/assets/couple-portrait.webp";
      assert.ok(!paths.some(path => /\/entrance-[\w-]+\.css$/.test(path)),
        "Account must not download the cinematic stylesheet");
      assert.ok(!paths.includes(portraitPath), "Account must not load the hidden home portrait");
      assert.ok(!paths.some(path => /\/game-[\w-]+\.css$/.test(path)));
      await page.locator('[data-view="game"]').click();
      await page.locator("#game-tab-gomoku").waitFor();
      assert.ok(!paths.includes(portraitPath), "Games must not load the hidden home portrait");
      assert.ok(!paths.some(path => /\/entrance-[\w-]+\.css$/.test(path)),
        "Games must not download the cinematic stylesheet");
      assert.ok(paths.some(path => /\/game-[\w-]+\.css$/.test(path)));
      await page.locator('[data-view="home"]').click();
      await page.locator(".dashboard-event-card").first().waitFor();
      await page.locator("#entrance-replay").waitFor();
      assert.equal(paths.filter(path => /\/entrance-[\w-]+\.css$/.test(path)).length, 1);
      assert.ok(await page.locator('link[data-feature-style="entrance"]').evaluate(link => !!link.sheet),
        "Opening Home loads the cinematic stylesheet before making Replay available");
      await page.locator(".hero-portrait img").evaluate(image => image.decode());
      assert.ok(paths.includes(portraitPath), "Opening Home must load the portrait");
      await checkRoseStyle(page, 390);
    }
    assert.deepEqual(errors, []);
    console.log(packed ? "PACKED_WEAK_NETWORK" : "RAW_WEAK_NETWORK", JSON.stringify(report));
    return report;
  } finally { await context.close(); }
}

const modulePath = process.env.PREVIEW_BROWSER_MODULE;
if (!modulePath) throw Error("Set PREVIEW_BROWSER_MODULE");
const { chromium } = await import(pathToFileURL(modulePath).href);
const server = createServer((req, res) => { serve(req, res).catch(() => res.destroy()); });
await new Promise(done => server.listen(0, "127.0.0.1", done));
const url = "http://127.0.0.1:" + server.address().port + "/";
const browser = await chromium.launch({ headless: true });
try {
  const baseline = await profile(browser, url + "raw/", false);
  const packed = await profile(browser, url, true);
  assert.ok(packed.code < baseline.code * .4, JSON.stringify({ baseline, packed }));
  await checkCompactTimelineFilters(browser, url);
  await checkArcade(browser, url);
  await checkPlanetGestures(browser, url);
  await checkPackedData(browser, url);
  await checkCoupleWorkflows(browser, url);
  await checkMailbox(browser, url);
  await checkRouteEntries(browser, url);
  await checkEnlargedHeader(browser, url);
  await checkGallery(browser, url);
  const deskReader = await browser.newPage({ hasTouch: true, reducedMotion: "reduce" });
  try { await checkDeskReturn(deskReader, url); } finally { await deskReader.close(); }
  await checkAnniversaryCard(browser, url);
  console.log("PASS: bundled release, deferred styles, simulated weak network and large data");
} finally {
  await browser.close();
  await new Promise(done => server.close(done));
}
