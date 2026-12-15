import assert from "node:assert/strict";

async function prepare(browser, url, dpr, variant, label) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr, reducedMotion: "reduce"
  });
  const page = await context.newPage();
  const requests = [];
  page.on("request", request => {
    if (request.url().includes("reader-fixture=")) requests.push(request.url());
  });
  await page.goto(url + "#album");
  await page.locator("[data-album-search]").waitFor();
  await page.locator(".album-card").first().waitFor();
  await page.evaluate(async ({ variant, label }) => {
    const { renderAlbum } = await import("/paper-ui.js");
    const original = "/assets/seaside.jpg?reader-fixture=" + label;
    const thumb = "/assets/" + variant + "?reader-fixture=" + label;
    renderAlbum([{ id: "reader-fixture", title: "Reader measurement", date: "2026-11-22",
      assets: [
        { path: "cover.jpg", url: "/assets/cafe-480.jpg" },
        { path: "target.jpg", url: original, ...(variant ? { thumbnail: thumb } : {}),
          ...(label === "gif-path" ? { mime: "image/gif" } : {}) },
        ...(label === "focus" ? [{ path: "last.jpg", url: "/assets/cafe-480.jpg" }] : [])
      ] }]);
  }, { variant, label });
  await page.getByRole("button", { name: "查看Reader measurement的照片" }).click();
  await page.locator("#reader[open] img").evaluate(img => img.decode());
  return { context, page, requests };
}

async function firstDecode(page) {
  return page.evaluate(async () => {
    performance.clearResourceTimings();
    const start = performance.now();
    document.querySelector('[data-photo-step="1"]').click();
    const image = document.querySelector("#reader[open] img");
    await image.decode();
    const source = image.currentSrc;
    const entry = performance.getEntriesByName(source).find(resource => resource.encodedBodySize);
    return { ms: Math.round(performance.now() - start), body: entry?.encodedBodySize,
      width: image.naturalWidth, source };
  });
}

async function sample(browser, url, dpr, variant, label, measureNetwork = false) {
  const { context, page, requests } = await prepare(browser, url, dpr, variant, label);
  try {
    if (measureNetwork) {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 80,
        downloadThroughput: 100 * 1024, uploadThroughput: 100 * 1024,
        connectionType: "cellular3g" });
    }
    const photo = await firstDecode(page);
    const original = "/assets/seaside.jpg?reader-fixture=" + label;
    assert.ok((await page.locator(".photo-caption a").getAttribute("href")).endsWith(original));
    if (dpr > 1) {
      await page.waitForFunction(suffix =>
        document.querySelector("#reader[open] img")?.currentSrc.endsWith(suffix), original);
      const fullWidth = await page.locator("#reader[open] img").evaluate(img => img.naturalWidth);
      assert.ok(fullWidth > photo.width);
    }
    return { ...photo, requests };
  } finally { await context.close(); }
}

async function checkFallback(browser, url, originalWidth) {
  const missing = "missing-reader-derivative.jpg";
  const { context, page, requests } = await prepare(browser, url, 1, missing, "fallback");
  try {
    const original = "/assets/seaside.jpg?reader-fixture=fallback";
    await page.locator('[data-photo-step="1"]').click();
    // The failed thumbnail can reject decode() before its error handler swaps src.
    await page.waitForFunction(suffix => {
      const image = document.querySelector("#reader[open] img");
      return image?.currentSrc.endsWith(suffix) && image.complete;
    }, original);
    const width = await page.locator("#reader[open] img").evaluate(async image => {
      await image.decode();
      return image.naturalWidth;
    });
    assert.equal(width, originalWidth);
    assert.ok((await page.locator(".photo-caption a").getAttribute("href")).endsWith(original));
    assert.deepEqual(requests.map(value => new URL(value).pathname),
      ["/assets/" + missing, "/assets/seaside.jpg"]);
    return { width, source: original, requests };
  } finally { await context.close(); }
}

export async function checkReaderPhoto(browser, url) {
  const baseline = await sample(browser, url, 1, "", "original", true);
  const mobile = await sample(browser, url, 1, "seaside-480.jpg", "mobile", true);
  assert.match(baseline.source, /seaside\.jpg/);
  assert.match(mobile.source, /seaside-480\.jpg/);
  assert.deepEqual(mobile.requests.map(value => new URL(value).pathname),
    ["/assets/seaside-480.jpg"]);
  assert.ok(mobile.body > 0 && mobile.body < baseline.body / 4);
  // No speed threshold: CI runner timing is reported, not used to gate this path.
  const retina = await sample(browser, url, 3, "seaside-480.jpg", "retina", true);
  assert.match(retina.source, /seaside-480\.jpg/);
  assert.deepEqual(retina.requests.map(value => new URL(value).pathname),
    ["/assets/seaside-480.jpg", "/assets/seaside.jpg"]);
  const fallback = await checkFallback(browser, url, baseline.width);
  const gifPath = await sample(browser, url, 1, "seaside-480.jpg", "gif-path");
  assert.deepEqual(gifPath.requests.map(value => new URL(value).pathname), ["/assets/seaside.jpg"]);
  console.log("READER_NETWORK", JSON.stringify({ baseline, mobile, retina, fallback }));
  await checkCancelledUpgrade(browser, url);
  await checkReaderFocus(browser, url);
}

async function checkCancelledUpgrade(browser, url) {
  const { context, page } = await prepare(browser, url, 3, "seaside-480.jpg", "cancel");
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  try {
    await page.route("**/assets/seaside.jpg?reader-fixture=cancel", async route => {
      await hold;
      await route.continue().catch(() => {});
    });
    const requested = page.waitForRequest("**/assets/seaside.jpg?reader-fixture=cancel");
    const preview = await firstDecode(page);
    assert.match(preview.source, /seaside-480\.jpg/);
    await requested;
    await page.locator(".reader-close").click();
    await page.locator("#reader[open]").waitFor({ state: "hidden" });
    release();
    await page.waitForFunction(() => !document.querySelector("#reader-content img"));
  } finally {
    release();
    await context.close();
  }
}


export async function checkReaderFocus(browser, url) {
  const { context, page } = await prepare(browser, url, 1, "", "focus");
  try {
    await page.setViewportSize({ width: 320, height: 350 });
    const next = page.locator('[data-photo-step="1"]');
    const previous = page.locator('[data-photo-step="-1"]');
    const position = page.locator("[data-photo-position]");
    await next.scrollIntoViewIfNeeded();
    await next.press("Enter");
    assert.equal(await position.textContent(), "2 / 3");
    assert.equal(await next.evaluate(node => node === document.activeElement), true,
      "After Next, Enter should keep turning pages forward");
    await next.evaluate(node => node.scrollIntoView({ block: "end", behavior: "instant" }));
    await page.keyboard.press("Enter");
    assert.equal(await position.textContent(), "3 / 3");
    assert.ok(await previous.evaluate(node => {
      const rect = node.getBoundingClientRect();
      const dialog = node.closest("dialog").getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const unobscured = [rect.top + 1, rect.bottom - 1].every(y =>
        node.contains(document.elementFromPoint(x, y)));
      return node === document.activeElement && rect.top >= dialog.top &&
        rect.bottom <= dialog.bottom && unobscured;
    }), "At the last photo Previous must receive visible focus");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await position.textContent(), "2 / 3");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await position.textContent(), "1 / 3");
    assert.equal(await next.evaluate(node => node === document.activeElement), true);
  } finally { await context.close(); }
}
