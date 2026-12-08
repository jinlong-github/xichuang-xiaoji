import assert from "node:assert/strict";

const filmPath = "/assets/entrance-cinematic.webp";

async function openDirect(page, url, route) {
  const requests = [];
  const record = request => requests.push(new URL(request.url()).pathname);
  page.on("request", record);
  await page.goto(url + "?mode=demo#" + route);
  await page.waitForFunction(async () => (await import("/access.js")).accessState().ready);
  await page.locator('[data-page="' + route + '"]').waitFor();
  await page.waitForLoadState("load");
  page.off("request", record);
  assert.equal(requests.filter(path => path.includes("/assets/entrance-cinematic.")).length, 0);
  assert.equal(await page.locator("#love-entrance").count(), 0);
  const report = await page.evaluate(() => {
    const entries = performance.getEntriesByType("resource");
    return {
      resources: entries.length,
      transferred: entries.reduce((n, x) => n + x.transferSize, 0),
      decoded: entries.reduce((n, x) => n + x.decodedBodySize, 0),
      domNodes: document.querySelectorAll("*").length
    };
  });
  console.log("STARTUP " + route + " " + JSON.stringify(report));
}

async function freshPage(browser, check) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try { await check(await context.newPage()); }
  finally { await context.close(); }
}

async function checkCover(page, width) {
  const dialog = page.locator("#love-entrance[open][data-phase=ready]");
  await dialog.waitFor();
  const result = await dialog.evaluate(element => {
    const field = element.querySelector(".entrance-heartfield");
    const enter = element.querySelector(".entrance-enter");
    const canvas = element.querySelector(".entrance-flow");
    const tile = field.querySelector("pattern");
    const { width, height } = field.getBoundingClientRect();
    return { width, height, innerHeight, hearts: tile.querySelectorAll("use").length,
      solid: tile.querySelectorAll(".entrance-heart-solid").length,
      animations: element.getAnimations({ subtree: true }).length, canvasArea: canvas.width *
        canvas.height, focused: enter === document.activeElement };
  });
  assert.ok(result.width >= width && result.height >= result.innerHeight);
  assert.ok(result.hearts >= 16 && result.solid >= 5);
  assert.equal(result.animations, 0);
  assert.ok(result.canvasArea <= 300 * 150);
  assert.equal(result.focused, true);
  await dialog.locator(".entrance-enter").press("Enter");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await page.locator("#main").evaluate(main => main === document.activeElement), true);
}

export async function checkNeonEntrance(browser, url) {
  for (const [width, height, action] of [[320, 640, "reduced"], [390, 844, "settle"],
    [1440, 900, "skip"]]) {
    const context = await browser.newContext({ viewport: { width, height },
      reducedMotion: action === "reduced" ? "reduce" : "no-preference" });
    try {
      const page = await context.newPage();
      await page.goto(url + "?mode=demo");
      if (action === "skip") await page.getByRole("button", { name: "跳过动画" }).click();
      await checkCover(page, width);
    } finally { await context.close(); }
  }
  console.log("PASS: 320/390/1440 neon hearts, reduced motion, settled cover and keyboard entry");
}

export async function checkStartupPerformance(browser, url) {
  await checkNeonEntrance(browser, url);
  await freshPage(browser, async account => {
    await openDirect(account, url, "account");
    const lazy = ["chapter", "timeline", "online-games", "companions", "life-space", "planet"];
    for (const id of lazy) {
      assert.equal(await account.locator("#" + id + " > *").count(), 0, id);
    }
  });
  await freshPage(browser, async page => {
    await openDirect(page, url, "album");
    await page.locator(".album-card").first().waitFor();
    await page.evaluate(() => { location.hash = "home"; });
    await page.locator("#entrance-replay").waitFor();
    const response = page.waitForResponse(value => new URL(value.url()).pathname === filmPath);
    await page.locator("#entrance-replay").click();
    await page.locator("#love-entrance[open]").waitFor();
    const asset = await response;
    assert.equal(asset.headers()["content-type"], "image/webp");
    const bytes = (await asset.body()).length;
    assert.ok(bytes > 0 && bytes <= 250000);
    console.log("PASS: direct routes skip cinematic asset; explicit replay loads " + bytes + " B");
  });
}
